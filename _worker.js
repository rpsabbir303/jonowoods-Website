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

    // SMTP responses can be multiline.
    // The final response line has the form:
    // 250 OK
    // rather than:
    // 250-...
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];

      if (/^\d{3} /.test(line)) {
        const code = Number(line.substring(0, 3));

        if (code >= 400) {
          throw new Error("SMTP error " + code + ": " + line);
        }

        return code;
      }
    }
  }
}

async function smtpCommand(writer, reader, command, expectedCodes) {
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

async function sendZohoEmail(env, { name, email, subject, message }) {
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

    // Authenticate using the support mailbox App Password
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

    // Send the email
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

    // Prevent user-supplied text from injecting email headers.
    const safeName = name.replace(/[\r\n]/g, " ");
    const safeEmail = email.replace(/[\r\n]/g, " ");
    const safeSubject = (
      subject || "Website Contact"
    ).replace(/[\r\n]/g, " ");

    const emailBody =
      "From: support@yogawithjen.life\r\n" +
      "To: support@yogawithjen.life\r\n" +
      "Reply-To: " + safeEmail + "\r\n" +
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
      message.replace(/\r?\n/g, "\r\n") +
      "\r\n.\r\n";

    await writer.write(
      new TextEncoder().encode(emailBody)
    );

    await readSmtpResponse(reader);

    // End the SMTP session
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

    socket.close();
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

```js
    // =========================================================
    // CONTACT FORM
    // POST /submit
    // =========================================================
    if (url.pathname === "/submit") {
      // Only allow POST requests
      if (request.method !== "POST") {
        return new Response(
          JSON.stringify({
            error: "Method not allowed."
          }),
          {
            status: 405,
            headers: {
              "Content-Type": "application/json",
              "Allow": "POST"
            }
          }
        );
      }

      try {
        const data = await request.formData();

        const name = String(data.get("name") || "").trim();
        const email = String(data.get("email") || "").trim();
        const subject = String(data.get("subject") || "").trim();
        const message = String(data.get("message") || "").trim();
        const website = String(data.get("website") || "").trim();

if (website) {
  return new Response(
    JSON.stringify({
      error: "Unable to process this request."
    }),
    {
      status: 400,
      headers: {
        "Content-Type": "application/json"
      }
    }
  );
}

        const turnstileToken = String(
          data.get("cf-turnstile-response") || ""
        ).trim();

        // -------------------------------------------------------
        // Honeypot anti-spam check
        // -------------------------------------------------------
        const honeypot = String(
          data.get("website") || ""
        ).trim();

        // Real visitors should never fill this hidden field.
        if (honeypot) {
          return new Response(
            JSON.stringify({
              success: true
            }),
            {
              status: 200,
              headers: {
                "Content-Type": "application/json"
              }
            }
          );
        }

        // -------------------------------------------------------
        // Required fields
        // -------------------------------------------------------
        if (!name || !email || !subject || !message) {
          return new Response(
            JSON.stringify({
              error: "Please fill out all required fields."
            }),
            {
              status: 400,
              headers: {
                "Content-Type": "application/json"
              }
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
              error: "Please enter a valid email address."
            }),
            {
              status: 400,
              headers: {
                "Content-Type": "application/json"
              }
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
              headers: {
                "Content-Type": "application/json"
              }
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
              headers: {
                "Content-Type": "application/json"
              }
            }
          );
        }

        // -------------------------------------------------------
        // Make sure Turnstile secret exists
        // -------------------------------------------------------
        if (!env.TURNSTILE_SECRET) {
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
              headers: {
                "Content-Type": "application/json"
              }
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
              secret: env.TURNSTILE_SECRET,
              response: turnstileToken,
              remoteip:
                request.headers.get("CF-Connecting-IP") ||
                undefined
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
              headers: {
                "Content-Type": "application/json"
              }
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
              headers: {
                "Content-Type": "application/json"
              }
            }
          );
        }

        // -------------------------------------------------------
        // Verify the Turnstile hostname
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
              headers: {
                "Content-Type": "application/json"
              }
            }
          );
        }

        // -------------------------------------------------------
        // Send message to Zoho
        // -------------------------------------------------------
        const zohoResponse = await fetch(
          "https://mail.zoho.com/api/accounts/928471485/messages",
          {
            method: "POST",
            headers: {
              "Authorization":
                "Zoho-oauthtoken " +
                env.ZOHO_SUPPORT_PASSWORD,
              "Content-Type": "application/json"
            },
            body: JSON.stringify({
              fromAddress: "support@yogawithjen.life",
              toAddress: "support@yogawithjen.life",
              subject:
                "🌐 New Website Contact Form Entry from " +
                name,
              content:
                "You received a message via your website contact form:\n\n" +
                "Name: " +
                name +
                "\n" +
                "Email: " +
                email +
                "\n" +
                "Subject: " +
                subject +
                "\n\n" +
                "Message:\n" +
                message
            })
          }
        );

        if (!zohoResponse.ok) {
          console.error(
            "Zoho delivery failed:",
            zohoResponse.status
          );

          return new Response(
            JSON.stringify({
              error:
                "We could not send your message right now. Please try again later."
            }),
            {
              status: 502,
              headers: {
                "Content-Type": "application/json"
              }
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
            headers: {
              "Content-Type": "application/json"
            }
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
            headers: {
              "Content-Type": "application/json"
            }
          }
        );
      }
    }


    // =========================================================
    // DECAP GITHUB OAUTH
    // =========================================================

    // Decap starts OAuth here
    if (url.pathname === "/auth") {
      const github = new URL(
        "https://github.com/login/oauth/authorize"
      );

      github.searchParams.set(
        "client_id",
        env.GITHUB_CLIENT_ID
      );

      github.searchParams.set(
        "redirect_uri",
        "https://yogawithjen.life/callback"
      );

      github.searchParams.set(
        "scope",
        "repo"
      );

      return Response.redirect(
        github.toString(),
        302
      );
    }

    // GitHub sends the authorization code here
    if (url.pathname === "/callback") {
      const code = url.searchParams.get("code");

      if (!code) {
        return new Response(
          "Missing authorization code",
          {
            status: 400
          }
        );
      }

      const tokenResponse = await fetch(
        "https://github.com/login/oauth/access_token",
        {
          method: "POST",
          headers: {
            Accept: "application/json",
            "Content-Type":
              "application/x-www-form-urlencoded"
          },
          body: new URLSearchParams({
            client_id: env.GITHUB_CLIENT_ID,
            client_secret:
              env.GITHUB_CLIENT_SECRET,
            code
          })
        }
      );

      const data =
        await tokenResponse.json();

      if (!data.access_token) {
        return new Response(
          JSON.stringify(data),
          {
            status: 401,
            headers: {
              "Content-Type":
                "application/json"
            }
          }
        );
      }

      const content = {
        token: data.access_token,
        provider: "github"
      };

      return new Response(
        `
<!doctype html>
<html>
<body>
<script>
(function () {
  const message = ${JSON.stringify(
    `authorization:github:success:${JSON.stringify(
      content
    )}`
  )};

  function receiveMessage(event) {
    if (
      typeof event.data === "string" &&
      event.data.indexOf("authorizing:github") === 0
    ) {
      window.opener.postMessage(
        message,
        event.origin
      );

      window.removeEventListener(
        "message",
        receiveMessage
      );

      setTimeout(function () {
        window.close();
      }, 300);
    }
  }

  window.addEventListener(
    "message",
    receiveMessage,
    false
  );

  // Tell Decap that authorization has started
  window.opener.postMessage(
    "authorizing:github",
    "*"
  );
})();
</script>
</body>
</html>
        `,
        {
          headers: {
            "Content-Type":
              "text/html"
          }
        }
      );
    }

    // =========================================================
    // NORMAL WEBSITE REQUESTS
    // =========================================================
    return env.ASSETS.fetch(request);
  }
};