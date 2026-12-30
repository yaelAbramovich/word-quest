"use strict";
// Daily report, step 4: sending the email through Gmail (SMTP, an "app password"). Plain code: nodemailer is GIVEN to it (so the tests can use a fake one
// or the real one in memory), and the address and password are given too: nothing is read from the environment here and nothing is logged.
//
//   const mailer = makeMailer(nodemailer, { user, pass });     user = the Gmail address that sends, pass = its app password
//   await mailer.send({ to, subject, html, text })             -> { sent: true, messageId }
//   await mailer.dryRun({ to, subject, html, text })           -> { sent: false, to, subject, htmlBytes, textBytes, rawBytes }  (builds the whole message in memory, opens NO connection)
//
// Everything a real send would check is checked first (a wrong address, a subject with a line break, an empty body): before anything is sent.
// The password never appears in a result or in an error message, even if the mail server repeats it.

const FROM_NAME = "Slay the Word reports";
const ADDRESS = /^[^\s<>@",;:\\]+@[^\s<>@",;:\\]+\.[^\s<>@",;:\\]+$/;
const oneLine = (s) => typeof s === "string" && s.trim().length > 0 && !/[\r\n]/.test(s);

function checked(cfg, msg) {
  const user = cfg && cfg.user, pass = cfg && cfg.pass;
  if (typeof user !== "string" || !ADDRESS.test(user)) throw new Error("the sender address is missing or is not an email address");
  if (typeof pass !== "string" || !pass.trim()) throw new Error("the Gmail app password is missing");
  if (!msg || typeof msg.to !== "string" || !ADDRESS.test(msg.to)) throw new Error("the recipient address is missing or is not an email address");
  if (!oneLine(msg.subject)) throw new Error("the subject is empty or has a line break");
  if (typeof msg.html !== "string" || !msg.html) throw new Error("the HTML part of the email is empty");
  if (typeof msg.text !== "string" || !msg.text) throw new Error("the text part of the email is empty");
  return { from: `"${FROM_NAME}" <${user}>`, to: msg.to, subject: msg.subject, html: msg.html, text: msg.text };
}

// An error from the mail server, with the password (as typed, and without its spaces: Google shows it in groups of four) taken out.
function cleaned(e, pass) {
  let text = String((e && e.message) || e);
  for (const secret of [pass, pass.replace(/\s+/g, "")]) if (secret) text = text.split(secret).join("***");
  const err = new Error("sending the report failed: " + text);
  if (e && e.code) err.code = e.code;
  return err;
}

// The whole message as text (headers, both parts), built in memory with nodemailer's "stream" transport. Nothing is sent.
async function buildMessage(nodemailer, m) {
  const t = nodemailer.createTransport({ streamTransport: true, buffer: true, newline: "unix" });
  const info = await t.sendMail({ from: m.from, to: m.to, subject: m.subject, html: m.html, text: m.text });
  return info.message.toString("utf8");
}

function makeMailer(nodemailer, cfg) {
  let transport = null;
  const smtp = () => transport || (transport = nodemailer.createTransport({ host: "smtp.gmail.com", port: 465, secure: true, auth: { user: cfg.user, pass: cfg.pass } }));
  return {
    async send(msg) {
      const m = checked(cfg, msg);
      try {
        const info = await smtp().sendMail(m);
        return { sent: true, messageId: info && info.messageId };
      } catch (e) { throw cleaned(e, cfg.pass); }
    },
    async dryRun(msg) {
      const m = checked(cfg, msg), raw = await buildMessage(nodemailer, m);
      return { sent: false, to: m.to, subject: m.subject, htmlBytes: Buffer.byteLength(m.html), textBytes: Buffer.byteLength(m.text), rawBytes: Buffer.byteLength(raw) };
    },
  };
}

const isAddress = (a) => typeof a === "string" && ADDRESS.test(a);

module.exports = { makeMailer, buildMessage, isAddress };
