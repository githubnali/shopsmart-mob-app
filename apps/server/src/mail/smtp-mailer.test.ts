import assert from 'node:assert/strict';
import { type AddressInfo, createServer } from 'node:net';
import { after, before, beforeEach, test } from 'node:test';

import { SmtpMailer } from './smtp-mailer.js';

// A tiny pretend mail server on this computer. It writes down what it gets and sends nothing.
let received: string[] = [];
let refuse = false;
const server = createServer((socket) => {
  let inMessage = false;
  let rest = '';
  socket.write('220 pretend\r\n');
  socket.on('error', () => {});
  socket.on('data', (data) => {
    const lines = (rest + data).split('\r\n');
    rest = lines.pop() ?? '';
    for (const line of lines) {
      received.push(line);
      if (inMessage) {
        if (line !== '.') continue;
        inMessage = false;
        socket.write('250 saved\r\n');
      } else if (line === 'DATA') {
        inMessage = true;
        socket.write('354 go on\r\n');
      } else if (line.startsWith('RCPT') && refuse) socket.write('550 secret inner reason\r\n');
      else if (line === 'QUIT') socket.end('221 bye\r\n');
      else socket.write('250 ok\r\n');
    }
  });
});

let mailer: SmtpMailer;
before(async () => {
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  mailer = new SmtpMailer({ host: '127.0.0.1', port, from: 'no-reply@shopsmart.example' });
});
after(() => server.close());
beforeEach(() => {
  received = [];
  refuse = false;
});

const mail = { to: 'kyle@email.com', subject: 'Your Shopsmart code', text: 'Your code is 0154.' };

test('sends the email to the right person', async () => {
  await mailer.send(mail);
  assert.ok(received.includes('MAIL FROM:<no-reply@shopsmart.example>'));
  assert.deepEqual(received.filter((line) => line.startsWith('RCPT')), ['RCPT TO:<kyle@email.com>']);
  assert.ok(received.includes('From: Shopsmart <no-reply@shopsmart.example>'));
  assert.ok(received.includes('Subject: Your Shopsmart code'));
  assert.ok(received.includes('Your code is 0154.'));
});

test('an address with a comma never becomes two people', async () => {
  await mailer.send({ ...mail, to: 'stranger@x.example,kyle@email.com' }).catch(() => {});
  assert.ok(received.filter((line) => line.startsWith('RCPT')).length <= 1);
  assert.ok(!received.includes('RCPT TO:<kyle@email.com>'));
});

test('when it cannot be sent, the person hears that, but not the inner reason', async () => {
  refuse = true;
  await assert.rejects(mailer.send(mail), (error: Error & { code: string }) => {
    assert.equal(error.code, 'UPSTREAM_UNAVAILABLE');
    assert.match(error.message, /could not send the email/);
    assert.doesNotMatch(error.message, /secret/);
    return true;
  });
  await assert.rejects(mailer.deliver(mail), /secret inner reason/); // the test command does show it
});

test('a company that offers no safe connection gets nothing', async () => {
  // "0.0.0.0" reaches the same pretend server, but does not count as this computer.
  const { port } = server.address() as AddressInfo;
  const outside = new SmtpMailer({ host: '0.0.0.0', port, user: 'me', password: 'hidden-word', from: 'me@x.example' });
  await assert.rejects(outside.send(mail));
  assert.ok(!received.some((line) => /AUTH|MAIL FROM|hidden-word|0154/.test(line)));
});
