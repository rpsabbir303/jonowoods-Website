```js
import { connect } from "cloudflare:sockets";

function base64(value) {
  return btoa(unescape(encodeURIComponent(value)));
}

async function readSmtpResponse(reader) {
  let buffer = "";

  while (true) {
    const { value, done } = await reader.read();

    if (done) {
      throw new Error("SMTP connection closed unexpectedly.");
    }

    buffer += new TextDecoder().decode(value);

    const lines = buffer.split("\r\n");

    for (const line of lines) {
      if (/^\d{3} /.test(line)) {
        const code = Number(line.substring(0, 3));

        if (code >= 400) {
          throw new Error(
            "SMTP error " + code + ": " + line
          );
        }

        return code;
      }
    }
  }
}

async function smtpCommand(
  writer,
  reader,
  command,
  expectedCodes
) {
  await writer.write(
    new TextEncoder().encode(command + "\r\n")
  );

  const code = await readSmtpResponse(reader);

  if (!expectedCodes.includes(code)) {
    throw new Error(
      "Unexpected SMTP response: " + code
    );
  }

  return code;
}

async function sendZohoEmail(
  env,
  { name, email, subject, message }
) {
  if (!env.ZOHO_SUPPORT_APP_PASSWORD) {
    throw new Error(
      "ZOHO_SUPPORT_APP_PASSWORD is not configured."
    );
  }

  const socket = connect(
    {
      hostname: "smtp.zoho.com",
      port: 465
    },
    {
      secureTransport: "on"
    }
  );

  await socket.opened;

  const writer = socket.writable.getWriter();
  const reader = socket.readable.getReader();

  try {
    // Zoho SMTP greeting
    await readSmtpResponse(reader);

    // Identify ourselves
    await smtpCommand(
      writer,
      reader,
      "EHLO yogawithjen.life",
      [250]
    );

    // Authenticate
    await smtpCommand(
      writer,
      reader,
      "AUTH LOGIN",
      [334]
    );

    await smtpCommand(
      writer,
      reader,
      base64("support@yogawithjen.life"),
      [334]
    );

    await smtpCommand(
      writer,
      reader,
      base64(env.ZOHO_SUPPORT_APP_PASSWORD),
      [235]
    );

    // Send message
    await smtpCommand(
      writer,
      reader,
      "MAIL FROM:<support@yogawithjen.life>",
      [250]
    );

    await smtpCommand(
      writer,
      reader,
      "RCPT TO:<support@yogawithjen.life>",
      [250, 251]
    );

    await smtpCommand(
      writer,
      reader,
      "DATA",
      [354]
    );

    // Prevent user input from injecting email headers.
    const safeName = name.replace(/[\r\n]/g, " ");
    const safeEmail = email.replace(/[\r\n]/g, " ");
    const safeSubject = (
      subject || "Website Contact"
    ).replace(/[\r\n]/g, " ");

    // SMTP dot-stuffing for message lines beginning with "."
    const safeMessage = message
      .replace(/\r?\n/g, "\r\n")
      .replace(/\r\n\./g, "\r\n..");

    const emailBody =
      "From: support@yogawithjen.life\r\n" +
      "To: support@yogawithjen.life\r\n" +
      "Reply-To: " +
      safeEmail +
      "\r\n" +
      "Subject: 🌐 New Website Contact Form Entry from " +
      safeName +
      "\r\n" +
      "Content-Type: text/plain; charset=UTF-8\r\n" +
      "\r\n" +
      "You received a message via your website contact form:\r\n" +
      "\r\n" +
      "Name: " +
      safeName +
      "\r\n" +
      "Email: " +
      safeEmail +
      "\r\n" +
      "Subject: " +
      safeSubject +
      "\r\n" +
      "\r\n" +
      "Message:\r\n" +
      safeMessage +
      "\r\n.\r\n";

    await writer.write(
      new TextEncoder().encode(emailBody)
    );

    await readSmtpResponse(reader);

    // End SMTP session
    await writer.write(
      new TextEncoder().encode("QUIT\r\n")
    );

    await readSmtpResponse(reader);

  } finally {
    try {
      reader.releaseLock();
    } catch {}

    try {
      writer.releaseLock();
    } catch {}

    try {
      await socket.close();
    } catch {}
  }
}

export async function onRequestPost(context) {
  const request = context.request;

  const jsonHeaders = {
    "Content-Type": "application/json"
  };

  try {
    const data = await request.formData();

    const name = String(
      data.get("name") || ""
    ).trim();

    const email = String(
      data.get("email") || ""
    ).trim();

    const subject = String(
      data.get("subject") || ""
    ).trim();

    const message = String(
      data.get("message") || ""
    ).trim();

    const website = String(
      data.get("website") || ""
    ).trim();

    const turnstileToken = String(
      data.get("cf-turnstile-response") || ""
    ).trim();

    // -------------------------------------------------------
    // Honeypot anti-spam check
    // -------------------------------------------------------
    // Real visitors should never fill the hidden "website"
    // field. Bots that fill it get a fake success response.
    if (website) {
      return new Response(
        JSON.stringify({
          success: true
        }),
        {
          status: 200,
          headers: jsonHeaders
        }
      );
    }

    // -------------------------------------------------------
    // Required fields
    // -------------------------------------------------------
    if (
      !name ||
      !email ||
      !subject ||
      !message
    ) {
      return new Response(
        JSON.stringify({
          error:
            "Please fill out all required fields."
        }),
        {
          status: 400,
          headers: jsonHeaders
        }
      );
    }

    // -------------------------------------------------------
    // Basic email validation
    // -------------------------------------------------------
    const emailPattern =
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!emailPattern.test(email)) {
      return new Response(
        JSON.stringify({
          error:
            "Please enter a valid email address."
        }),
        {
          status: 400,
          headers: jsonHeaders
        }
      );
    }

    // -------------------------------------------------------
    // Limit field lengths
    // -------------------------------------------------------
    if (
      name.length > 100 ||
      email.length > 254 ||
      subject.length > 200 ||
      message.length > 5000
    ) {
      return new Response(
        JSON.stringify({
          error:
            "One or more fields are too long. Please shorten your message and try again."
        }),
        {
          status: 400,
          headers: jsonHeaders
        }
      );
    }

    // -------------------------------------------------------
    // Require Turnstile
    // -------------------------------------------------------
    if (!turnstileToken) {
      return new Response(
        JSON.stringify({
          error:
            "Please complete the security check and try again."
        }),
        {
          status: 400,
          headers: jsonHeaders
        }
      );
    }

    // -------------------------------------------------------
    // Make sure Turnstile secret exists
    // -------------------------------------------------------
    if (!context.env.TURNSTILE_SECRET) {
      console.error(
        "TURNSTILE_SECRET is not configured."
      );

      return new Response(
        JSON.stringify({
          error:
            "The contact form is temporarily unavailable. Please try again later."
        }),
        {
          status: 500,
          headers: jsonHeaders
        }
      );
    }

    // -------------------------------------------------------
    // Verify Turnstile with Cloudflare
    // -------------------------------------------------------
    const turnstileResponse = await fetch(
      "https://challenges.cloudflare.com/turnstile/v0/siteverify",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          secret:
            context.env.TURNSTILE_SECRET,
          response: turnstileToken,
          remoteip:
            request.headers.get(
              "CF-Connecting-IP"
            ) || undefined
        })
      }
    );

    if (!turnstileResponse.ok) {
      console.error(
        "Turnstile Siteverify request failed:",
        turnstileResponse.status
      );

      return new Response(
        JSON.stringify({
          error:
            "Unable to verify the security check. Please try again."
        }),
        {
          status: 502,
          headers: jsonHeaders
        }
      );
    }

    const turnstileResult =
      await turnstileResponse.json();

    // -------------------------------------------------------
    // Reject failed Turnstile validation
    // -------------------------------------------------------
    if (!turnstileResult.success) {
      console.warn(
        "Turnstile validation failed:",
        turnstileResult["error-codes"] || []
      );

      return new Response(
        JSON.stringify({
          error:
            "The security check could not be verified. Please try again."
        }),
        {
          status: 403,
          headers: jsonHeaders
        }
      );
    }

    // -------------------------------------------------------
    // Confirm Turnstile action
    // -------------------------------------------------------
    if (
      turnstileResult.action &&
      turnstileResult.action !== "contact"
    ) {
      console.warn(
        "Unexpected Turnstile action:",
        turnstileResult.action
      );

      return new Response(
        JSON.stringify({
          error:
            "The security check could not be verified. Please try again."
        }),
        {
          status: 403,
          headers: jsonHeaders
        }
      );
    }

    // -------------------------------------------------------
    // Confirm authorized hostname
    // -------------------------------------------------------
    const allowedHostnames = [
      "yogawithjen.life",
      "www.yogawithjen.life"
    ];

    if (
      turnstileResult.hostname &&
      !allowedHostnames.includes(
        turnstileResult.hostname
      )
    ) {
      console.warn(
        "Unexpected Turnstile hostname:",
        turnstileResult.hostname
      );

      return new Response(
        JSON.stringify({
          error:
            "The security check could not be verified. Please try again."
        }),
        {
          status: 403,
          headers: jsonHeaders
        }
      );
    }

    // -------------------------------------------------------
    // Send through Zoho SMTP
    // -------------------------------------------------------
    try {
      await sendZohoEmail(context.env, {
        name,
        email,
        subject,
        message
      });
    } catch (zohoError) {
      console.error(
        "Zoho SMTP delivery failed:",
        zohoError
      );

      return new Response(
        JSON.stringify({
          error:
            "We could not send your message right now. Please try again later."
        }),
        {
          status: 502,
          headers: jsonHeaders
        }
      );
    }

    // -------------------------------------------------------
    // Success
    // -------------------------------------------------------
    return new Response(
      JSON.stringify({
        success: true
      }),
      {
        status: 200,
        headers: jsonHeaders
      }
    );

  } catch (err) {
    console.error(
      "Contact form error:",
      err
    );

    return new Response(
      JSON.stringify({
        error:
          "Something went wrong while sending your message. Please try again later."
      }),
      {
        status: 500,
        headers: jsonHeaders
      }
    );
  }
}
```
