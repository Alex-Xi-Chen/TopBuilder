// Run once as the Firebase project owner. Re-running keeps the delivery position.
function installContactNotifications() {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const settings = PropertiesService.getScriptProperties();
    const start = { time: new Date().toISOString() };
    readContactMessages_(start, 1);
    for (const key of ['contactCursor', 'ackCursor']) {
      if (!settings.getProperty(key)) settings.setProperty(key, JSON.stringify(start));
    }
    if (!ScriptApp.getProjectTriggers().some(trigger => trigger.getHandlerFunction() === 'forwardContactMessages')) {
      ScriptApp.newTrigger('forwardContactMessages').timeBased().everyMinutes(1).create();
    }
  } finally {
    lock.releaseLock();
  }
}

function forwardContactMessages() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) return;
  try {
    const settings = PropertiesService.getScriptProperties();
    // Each delivery has its own checkpoint. A problem sending a customer
    // receipt must not repeat or hold up notifications to the company.
    const errors = [];
    for (const [key, deliver] of [['contactCursor', sendContactEmail_], ['ackCursor', sendAcknowledgement_]]) {
      try {
        const cursor = JSON.parse(settings.getProperty(key));
        if (!cursor) continue;
        for (const doc of readContactMessages_(cursor, 25)) {
          deliver(doc);
          settings.setProperty(key, JSON.stringify({ time: doc.fields.createdAt.timestampValue, name: doc.name }));
        }
      } catch (error) {
        errors.push(error);
      }
    }
    // Keep the refresh grant current even if the website has no inquiries.
    const grant = JSON.parse(settings.getProperty('larkGrant'));
    if (grant && Date.now() >= grant.renewAt) larkAccessToken_(true);
    if (errors.length) throw errors[0];
  } finally {
    lock.releaseLock();
  }
}

function readContactMessages_(cursor, limit) {
  const project = 'topbuilder-home';
  const endpoint = 'https://firestore.googleapis.com/v1/projects/' + project + '/databases/(default)/documents:runQuery';
  const values = [{ timestampValue: cursor.time }];
  if (cursor.name) values.push({ referenceValue: cursor.name });
  const structuredQuery = {
    from: [{ collectionId: 'contactMessages' }],
    orderBy: ['createdAt', '__name__'].map(fieldPath => ({ field: { fieldPath }, direction: 'ASCENDING' })),
    startAt: { values, before: !cursor.name },
    limit,
  };
  const response = UrlFetchApp.fetch(endpoint, {
    method: 'post',
    headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken(), 'x-goog-user-project': project },
    contentType: 'application/json',
    payload: JSON.stringify({ structuredQuery }),
    muteHttpExceptions: true,
  });
  if (response.getResponseCode() !== 200) {
    throw new Error('Could not read contactMessages (HTTP ' + response.getResponseCode() + ').');
  }
  return JSON.parse(response.getContentText()).filter(row => row.document).map(row => row.document);
}

function sendContactEmail_(doc) {
  const fields = doc.fields;
  const reference = doc.name.split('/').pop();
  const email = fields.email.stringValue.trim();
  // The account ID is the one the sender was signed in with: the rules accept
  // no other. A message typed on the website can name any account in its text,
  // and so can the name and email, which the rules check only for length. Staff
  // act on a deletion request by this line, so it comes first, and the name and
  // email are kept to one line each: nothing typed can come before it or pass
  // for it. The forms' name and email fields are one line, so they lose nothing.
  const body = ['Account ID: ' + (stringField_(fields, 'uid') || 'none'),
    'Sent from: ' + (stringField_(fields, 'source') || 'unknown'),
    'Name: ' + oneLine_(fields.name.stringValue), 'Email: ' + oneLine_(email),
    '', fields.message.stringValue].join('\n');
  const sender = Session.getEffectiveUser().getEmail();
  if (!isMailbox_(sender)) throw new Error('The internal notification sender is unavailable.');
  const raw = encodeMessage_(sender, {
    to: CONTACT_INBOX, replyTo: isMailbox_(email) ? email : null,
    subject: messageKind_(fields.message.stringValue).subject + safeReference_(reference),
    id: 'notice.' + safeReference_(reference), type: 'auto-generated',
    content: textPart_('plain', body),
  });
  Gmail.Users.Messages.send({ raw }, 'me');
}

const CONTACT_INBOX = 'contact@topbuilderhome.com';
const ACK_SUBJECT = 'Thank you for contacting TopBuilder';
const ACK_PARAGRAPHS = [
  'Hello,',
  'Thank you for contacting TopBuilder. We’ve received your message. A member of our team will review your inquiry and get back to you by email as soon as possible.',
  'If you’d like to add information while we review your inquiry, please reply to this email so we can keep the details together. For renovation projects, a brief description of the work and your preferred timeline can help us give you a more specific response.',
  'Thank you for taking the time to reach out.',
];

// The mobile app also writes to contactMessages (mobile-app/src/moderation.js):
// a request to delete an account, a report of a review (prefilled on the
// Contact screen; a report written on the website gets the same subject when
// it starts the same way), and a notice that someone blocked a person. Each
// starts with a line of its own, so the subject can name it (compared in
// lower case, as a person may type the line on the website). A block notice
// gets no acknowledgement: it is not a message to the team that waits for a
// reply, and the app has already told the person what blocking does. Only the
// app's own notice counts as one, by its whole first line: the website has no
// Block, and a visitor's message that happens to start with "Block notice"
// is an ordinary message, with its acknowledgement.
const MESSAGE_KINDS = [
  { firstLine: 'account deletion request', subject: 'TopBuilder account deletion request - ', acknowledge: true },
  { firstLine: 'report a review', subject: 'TopBuilder review report - ', acknowledge: true },
  { firstLine: 'block notice (sent by the app)', subject: 'TopBuilder block notice - ', acknowledge: false },
];
const CONTACT_MESSAGE = { subject: 'TopBuilder contact form - ', acknowledge: true };

function messageKind_(message) {
  const firstLine = String(message).trim().split(/\r?\n/)[0].trim().toLowerCase();
  return MESSAGE_KINDS.find(kind => firstLine.startsWith(kind.firstLine)) || CONTACT_MESSAGE;
}

// A text field of a Firestore REST document, or '' when it is missing (a
// message sent signed out has no uid).
function stringField_(fields, name) {
  const field = fields[name];
  return field && typeof field.stringValue === 'string' ? field.stringValue : '';
}

// A field on one line: any kind of line break becomes a space.
function oneLine_(value) {
  return String(value).replace(/[\r\n\u000b\u000c\u0085\u2028\u2029]+/g, ' ').trim();
}

function isMailbox_(email) {
  // Keep all form data in the staff notification, but only use a single,
  // header-safe address as a recipient or Reply-To.
  return email.length <= 200 && email.split('@')[0].length <= 64 &&
    /^[\w.!#$%&'*+/=?^_`{|}~-]+@(?:[a-z\d](?:[a-z\d-]*[a-z\d])?\.)+[a-z\d](?:[a-z\d-]*[a-z\d])?$/i.test(email);
}

function safeReference_(reference) {
  return /^[a-z\d_-]{1,100}$/i.test(reference) ? reference : Utilities.base64EncodeWebSafe(
    Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, reference)).replace(/=+$/, '');
}

function acknowledgementHtml_() {
  const paragraphs = ACK_PARAGRAPHS.map(p => '<p style="margin:0 0 16px">' + p + '</p>').join('');
  return '<div style="max-width:600px;font:15px/1.55 Arial,sans-serif;color:#222">' + paragraphs +
    '<p style="margin:0 0 10px">Best regards,<br><strong>The TopBuilder Team</strong><br>' +
    '<a href="mailto:' + CONTACT_INBOX + '">' + CONTACT_INBOX + '</a></p>' +
    '<img src="cid:topbuilder-logo" width="165" height="40" alt="TopBuilder"></div>';
}

function sendAcknowledgement_(doc) {
  if (!messageKind_(doc.fields.message.stringValue).acknowledge) return;
  const address = doc.fields.email.stringValue.trim();
  if (!isMailbox_(address) || address.toLowerCase() === CONTACT_INBOX) return;
  // A double submission should get one receipt. A different inquiry from the
  // same customer still gets its own acknowledgement.
  const cache = CacheService.getScriptCache();
  const submission = JSON.stringify([address.toLowerCase(), doc.fields.name.stringValue, doc.fields.message.stringValue]);
  const repeatKey = 'ack:' + Utilities.base64EncodeWebSafe(
    Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, submission));
  if (cache.get(repeatKey)) return;

  let logo = cache.get('topbuilder-logo');
  if (!logo) {
    const image = UrlFetchApp.fetch('https://topbuilderhome.com/src/assets/logo.png').getBlob();
    if (image.getContentType() !== 'image/png') throw new Error('Website logo is unavailable.');
    logo = Utilities.base64Encode(image.getBytes());
    cache.put('topbuilder-logo', logo, 21600);
  }
  const plain = ACK_PARAGRAPHS.concat('Best regards,\nThe TopBuilder Team\n' + CONTACT_INBOX).join('\n\n');
  const alternative = multipart_('alternative', [textPart_('plain', plain), textPart_('html', acknowledgementHtml_())]);
  const image = [
    'Content-Type: image/png; name="topbuilder.png"',
    'Content-Disposition: inline; filename="topbuilder.png"',
    'Content-ID: <topbuilder-logo>',
    'Content-Transfer-Encoding: base64', '', wrapBase64_(logo),
  ].join('\r\n');
  const id = 'ack.' + safeReference_(doc.name.split('/').pop());
  const raw = encodeMessage_(CONTACT_INBOX, {
    to: address, replyTo: CONTACT_INBOX, subject: ACK_SUBJECT,
    id, type: 'auto-replied',
    content: multipart_('related', [alternative, image]),
  });
  sendLarkAcknowledgement_(raw, id);
  cache.put(repeatKey, 'sent', 300);
}

function wrapBase64_(value) {
  return (value.match(/.{1,76}/g) || []).join('\r\n');
}

function textPart_(subtype, text) {
  return 'Content-Type: text/' + subtype + '; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n' +
    wrapBase64_(Utilities.base64Encode(text, Utilities.Charset.UTF_8));
}

function multipart_(type, parts) {
  const boundary = 'tb_' + Utilities.getUuid();
  return 'Content-Type: multipart/' + type + '; boundary="' + boundary + '"\r\n\r\n' +
    parts.map(part => '--' + boundary + '\r\n' + part + '\r\n').join('') + '--' + boundary + '--';
}

function encodeMessage_(sender, mail) {
  const headers = [
    'From: TopBuilder <' + sender + '>', 'To: ' + mail.to, 'Subject: ' + mail.subject,
    'Date: ' + new Date().toUTCString(),
    'Message-ID: <' + mail.id + '@topbuilderhome.com>', 'MIME-Version: 1.0',
    'Auto-Submitted: ' + mail.type, 'X-Auto-Response-Suppress: All',
  ];
  if (mail.replyTo) headers.push('Reply-To: ' + mail.replyTo);
  return Utilities.base64EncodeWebSafe(headers.concat(mail.content).join('\r\n'), Utilities.Charset.UTF_8);
}

const LARK_TOKEN_URL = 'https://open.larksuite.com/open-apis/authen/v2/oauth/token';
const LARK_SEND_URL = 'https://open.larksuite.com/open-apis/mail/v1/user_mailboxes/' + CONTACT_INBOX + '/messages/send';

// Run from the private editor to connect or renew the company mailbox.
function authorizeLarkMailbox() {
  const settings = PropertiesService.getScriptProperties();
  const clientId = settings.getProperty('larkClientId');
  if (!clientId || !settings.getProperty('larkClientSecret')) throw new Error('Set the private Lark app credentials first.');
  const nonce = Utilities.getUuid();
  const verifier = Utilities.getUuid() + Utilities.getUuid();
  settings.setProperty('larkConsent', JSON.stringify({ nonce, verifier, expires: Date.now() + 900000 }));
  const state = ScriptApp.newStateToken().withMethod('receiveLarkAuthorization')
    .withArgument('nonce', nonce).withTimeout(900).createToken();
  const params = {
    client_id: clientId, redirect_uri: larkCallbackUrl_(), response_type: 'code',
    scope: 'mail:user_mailbox.message:send offline_access', state,
    code_challenge: Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, verifier)).replace(/=+$/, ''),
    code_challenge_method: 'S256',
  };
  console.log('https://accounts.larksuite.com/open-apis/authen/v1/authorize?' +
    Object.keys(params).map(key => key + '=' + encodeURIComponent(params[key])).join('&'));
}

function larkCallbackUrl_() {
  return 'https://script.google.com/macros/d/' + ScriptApp.getScriptId() + '/usercallback';
}

function receiveLarkAuthorization(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const settings = PropertiesService.getScriptProperties();
    const consent = JSON.parse(settings.getProperty('larkConsent'));
    if (!consent || consent.expires < Date.now() || consent.nonce !== e.parameter.nonce || !e.parameter.code) {
      throw new Error('Mailbox authorization expired or was declined. Start a new authorization from the private editor.');
    }
    saveLarkGrant_({ grant_type: 'authorization_code', code: e.parameter.code,
      redirect_uri: larkCallbackUrl_(), code_verifier: consent.verifier });
    settings.deleteProperty('larkConsent');
    return HtmlService.createHtmlOutput('TopBuilder has connected the company mailbox for website acknowledgements.');
  } finally {
    lock.releaseLock();
  }
}

function saveLarkGrant_(params) {
  const settings = PropertiesService.getScriptProperties();
  const { status, data } = larkRequest_(LARK_TOKEN_URL, Object.assign(params, {
    client_id: settings.getProperty('larkClientId'), client_secret: settings.getProperty('larkClientSecret'),
  }));
  if (status !== 200 || data.code || !data.access_token || !data.refresh_token ||
      !(data.expires_in > 0) || !(data.refresh_token_expires_in > 0)) {
    throw new Error('Company mailbox authorization failed (HTTP ' + status + ', Lark ' + Number(data.code || 0) + ').');
  }
  const grant = { access: data.access_token, refresh: data.refresh_token,
    expires: Date.now() + data.expires_in * 1000,
    renewAt: Date.now() + Math.min(7 * 86400000, data.refresh_token_expires_in * 500) };
  // Refresh tokens rotate. Save the pair together before attempting delivery.
  settings.setProperty('larkGrant', JSON.stringify(grant));
  return grant.access;
}

function larkAccessToken_(force) {
  const grant = JSON.parse(PropertiesService.getScriptProperties().getProperty('larkGrant'));
  if (!grant) throw new Error('Authorize the company mailbox in the private editor.');
  if (!force && Date.now() + 60000 < grant.expires) return grant.access;
  return saveLarkGrant_({ grant_type: 'refresh_token', refresh_token: grant.refresh });
}

function sendLarkAcknowledgement_(raw, id) {
  const payload = { raw, dedupe_key: id };
  let result = larkRequest_(LARK_SEND_URL, payload, larkAccessToken_(false));
  if (result.status === 401) result = larkRequest_(LARK_SEND_URL, payload, larkAccessToken_(true));
  if (result.status !== 200 || result.data.code !== 0 || !result.data.data || !result.data.data.message_id) {
    throw new Error('Company mailbox delivery failed (HTTP ' + result.status + ', Lark ' + Number(result.data.code || 0) + ').');
  }
}

function larkRequest_(url, payload, token) {
  const response = UrlFetchApp.fetch(url, {
    method: 'post', contentType: 'application/json', payload: JSON.stringify(payload), muteHttpExceptions: true,
    headers: token ? { Authorization: 'Bearer ' + token } : {},
  });
  const status = response.getResponseCode();
  let data;
  try { data = JSON.parse(response.getContentText()); }
  catch (error) { throw new Error('Unexpected company mail service response (HTTP ' + status + ').'); }
  return { status, data };
}
