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
  const body = ['Name: ' + fields.name.stringValue, 'Email: ' + email, '', fields.message.stringValue].join('\n');
  sendMessage_({
    to: CONTACT_INBOX, replyTo: isMailbox_(email) ? email : null,
    subject: 'TopBuilder contact form - ' + safeReference_(reference),
    id: 'notice.' + safeReference_(reference), type: 'auto-generated',
    content: textPart_('plain', body),
  });
}

const CONTACT_INBOX = 'contact@topbuilderhome.com';
const ACK_SUBJECT = 'Thank you for contacting TopBuilder';
const ACK_PARAGRAPHS = [
  'Hello,',
  'Thank you for contacting TopBuilder. We’ve received your message. A member of our team will review your inquiry and get back to you by email as soon as possible.',
  'If you’d like to add information while we review your inquiry, please reply to this email so we can keep the details together. For renovation projects, a brief description of the work and your preferred timeline can help us give you a more specific response.',
  'Thank you for taking the time to reach out.',
];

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
  sendMessage_({
    to: address, replyTo: CONTACT_INBOX, subject: ACK_SUBJECT,
    id: 'ack.' + safeReference_(doc.name.split('/').pop()), type: 'auto-replied',
    content: multipart_('related', [alternative, image]),
  });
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

function sendMessage_(mail) {
  const sender = Session.getEffectiveUser().getEmail();
  if (!isMailbox_(sender)) throw new Error('The Google sender address is unavailable.');
  const headers = [
    'From: TopBuilder <' + sender + '>', 'To: ' + mail.to, 'Subject: ' + mail.subject,
    'Message-ID: <' + mail.id + '@topbuilderhome.com>', 'MIME-Version: 1.0',
    'Auto-Submitted: ' + mail.type, 'X-Auto-Response-Suppress: All',
  ];
  if (mail.replyTo) headers.push('Reply-To: ' + mail.replyTo);
  const raw = Utilities.base64EncodeWebSafe(headers.concat(mail.content).join('\r\n'), Utilities.Charset.UTF_8);
  Gmail.Users.Messages.send({ raw }, 'me');
}
