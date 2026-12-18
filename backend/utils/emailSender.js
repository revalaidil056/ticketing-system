const net = require('net');
const tls = require('tls');

function safeHeader(value, name) {
  const text = String(value || '');
  if (/[\r\n]/.test(text)) throw new Error(`Invalid ${name} email header`);
  return text;
}

function encodeHeader(value) {
  return `=?UTF-8?B?${Buffer.from(value, 'utf8').toString('base64')}?=`;
}

function encodeBody(value) {
  return Buffer.from(String(value || ''), 'utf8').toString('base64').match(/.{1,76}/g)?.join('\r\n') || '';
}

function openChannel(socket) {
  let buffer = '';
  let responseLines = [];
  const responses = [];
  const waiters = [];
  let closedError = null;
  const onData = (chunk) => {
    buffer += chunk.toString('utf8');
    let newline;
    while ((newline = buffer.indexOf('\n')) !== -1) {
      const line = buffer.slice(0, newline).replace(/\r$/, '');
      buffer = buffer.slice(newline + 1);
      responseLines.push(line);
      if (/^\d{3} /.test(line)) {
        const response = responseLines.join('\n');
        responseLines = [];
        const waiter = waiters.shift();
        if (waiter) waiter.resolve(response);
        else responses.push(response);
      }
    }
  };
  const onError = (error) => {
    closedError = error;
    while (waiters.length) waiters.shift().reject(error);
  };
  socket.on('data', onData);
  socket.on('error', onError);
  return {
    socket,
    dispose() {
      socket.removeListener('data', onData);
      socket.removeListener('error', onError);
    },
    read() {
      if (responses.length) return Promise.resolve(responses.shift());
      if (closedError) return Promise.reject(closedError);
      return new Promise((resolve, reject) => waiters.push({ resolve, reject }));
    }
  };
}

function assertCode(response, expected) {
  const code = Number(response.slice(0, 3));
  if (!expected.includes(code)) throw new Error(`SMTP ${code}: ${response.split('\n').join(' ')}`);
  return response;
}

async function sendSmtpEmail(message) {
  const host = process.env.SMTP_HOST;
  if (!host) throw new Error('SMTP_HOST is required when EMAIL_MODE=smtp');
  const port = Number(process.env.SMTP_PORT || 587);
  const implicitTls = process.env.SMTP_SECURE === 'true' || port === 465;
  const from = process.env.SMTP_FROM;
  const fromMatch = String(from || '').match(/^(?:.*<)?([^<>\s]+@[^<>\s]+)>?$/);
  if (!fromMatch) throw new Error('SMTP_FROM must contain a valid sender email address');

  let transport = implicitTls
    ? tls.connect({ host, port, servername: host })
    : net.connect({ host, port });
  transport.setTimeout(15000, () => transport.destroy(new Error('SMTP connection timed out')));
  let channel = openChannel(transport);
  const connected = new Promise((resolve, reject) => {
    const event = implicitTls ? 'secureConnect' : 'connect';
    transport.once(event, resolve);
    transport.once('error', reject);
  });
  await connected;
  try {
    assertCode(await channel.read(), [220]);
    let hello = assertCode(await (async () => {
      transport.write(`EHLO ${process.env.SMTP_HELO_NAME || 'ticketing.local'}\r\n`);
      return channel.read();
    })(), [250]);

    if (!implicitTls && /(?:^|\n)250[- ]STARTTLS(?:\n|$)/i.test(hello)) {
      transport.write('STARTTLS\r\n');
      assertCode(await channel.read(), [220]);
      channel.dispose();
      const secureSocket = tls.connect({ socket: transport, servername: host });
      await new Promise((resolve, reject) => {
        secureSocket.once('secureConnect', resolve);
        secureSocket.once('error', reject);
      });
      transport = secureSocket;
      transport.setTimeout(15000, () => transport.destroy(new Error('SMTP connection timed out')));
      channel = openChannel(secureSocket);
      secureSocket.write(`EHLO ${process.env.SMTP_HELO_NAME || 'ticketing.local'}\r\n`);
      hello = assertCode(await channel.read(), [250]);
    } else if (!implicitTls && process.env.SMTP_USER) {
      throw new Error('SMTP server did not offer STARTTLS for authenticated delivery');
    }

    if (process.env.SMTP_USER) {
      transport.write('AUTH LOGIN\r\n');
      assertCode(await channel.read(), [334]);
      transport.write(`${Buffer.from(process.env.SMTP_USER).toString('base64')}\r\n`);
      assertCode(await channel.read(), [334]);
      transport.write(`${Buffer.from(process.env.SMTP_PASS || '').toString('base64')}\r\n`);
      assertCode(await channel.read(), [235]);
    }

    const sender = fromMatch[1];
    const recipient = safeHeader(message.to_email, 'recipient');
    if (!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(recipient)) throw new Error('Invalid recipient email address');
    transport.write(`MAIL FROM:<${sender}>\r\n`);
    assertCode(await channel.read(), [250]);
    transport.write(`RCPT TO:<${recipient}>\r\n`);
    assertCode(await channel.read(), [250, 251]);
    transport.write('DATA\r\n');
    assertCode(await channel.read(), [354]);

    const subject = encodeHeader(safeHeader(message.subject, 'subject'));
    const fromHeader = safeHeader(from, 'sender');
    const text = encodeBody(message.body_text);
    let mimeBody;
    let contentType;
    if (message.body_html) {
      const boundary = `ticketing-${Date.now()}-${Math.random().toString(16).slice(2)}`;
      contentType = `multipart/alternative; boundary="${boundary}"`;
      mimeBody = [
        `--${boundary}`,
        'Content-Type: text/plain; charset=UTF-8',
        'Content-Transfer-Encoding: base64',
        '',
        text,
        `--${boundary}`,
        'Content-Type: text/html; charset=UTF-8',
        'Content-Transfer-Encoding: base64',
        '',
        encodeBody(message.body_html),
        `--${boundary}--`
      ].join('\r\n');
    } else {
      contentType = 'text/plain; charset=UTF-8';
      mimeBody = text;
    }
    const raw = [
      `From: ${fromHeader}`,
      `To: <${recipient}>`,
      `Subject: ${subject}`,
      `Date: ${new Date().toUTCString()}`,
      `Message-ID: <${Date.now()}.${Math.random().toString(16).slice(2)}@ticketing.local>`,
      'MIME-Version: 1.0',
      `Content-Type: ${contentType}`,
      '',
      mimeBody
    ].join('\r\n').replace(/(^|\r\n)\./g, '$1..');
    transport.write(`${raw}\r\n.\r\n`);
    assertCode(await channel.read(), [250]);
    transport.write('QUIT\r\n');
  } finally {
    channel.dispose();
    transport.end();
  }
}

async function sendEmail(message) {
  const mode = (process.env.EMAIL_MODE || 'log').toLowerCase();
  if (mode === 'log') {
    console.info(`[email-outbox] to=${message.to_email} subject=${String(message.subject).slice(0, 120)} preview=${String(message.body_text).slice(0, 160).replace(/\s+/g, ' ')}`);
    return 'log';
  }
  if (mode === 'smtp') {
    await sendSmtpEmail(message);
    return 'smtp';
  }
  throw new Error(`Unsupported EMAIL_MODE: ${mode}`);
}

module.exports = { sendEmail };
