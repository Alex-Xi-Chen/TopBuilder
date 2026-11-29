// Run once as the Firebase project owner. Re-running keeps the delivery position.
function installContactNotifications() {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const settings = PropertiesService.getScriptProperties();
    if (!settings.getProperty('contactCursor')) {
      const start = { time: new Date().toISOString() };
      readContactMessages_(start, 1);
      settings.setProperty('contactCursor', JSON.stringify(start));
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
    const cursor = JSON.parse(settings.getProperty('contactCursor'));
    if (!cursor) throw new Error('Run installContactNotifications first.');
    const remaining = MailApp.getRemainingDailyQuota();
    if (remaining === 0) return;
    const documents = readContactMessages_(cursor, Math.min(25, remaining));
    for (const doc of documents) {
      sendContactEmail_(doc);
      // Advance only after Google accepts the email. Failed sends and quota
      // limits leave the pending documents available to the next run.
      settings.setProperty('contactCursor', JSON.stringify({ time: doc.fields.createdAt.timestampValue, name: doc.name }));
    }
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
  const mail = {
    to: 'contact@topbuilderhome.com',
    name: 'TopBuilder website',
    subject: 'TopBuilder contact form — ' + reference,
    body: [
      'Name: ' + fields.name.stringValue,
      'Email: ' + email,
      '',
      fields.message.stringValue,
    ].join('\n'),
  };
  // Keep unusual addresses in the body. Only a single mailbox may be a header.
  if (/^[\w.!#$%&'*+/=?^_`{|}~-]+@(?:[a-z\d](?:[a-z\d-]*[a-z\d])?\.)+[a-z\d](?:[a-z\d-]*[a-z\d])?$/i.test(email)) {
    mail.replyTo = email;
  }
  MailApp.sendEmail(mail);
}
