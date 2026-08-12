import { connect } from "cloudflare:sockets";

export async function onRequestPost(context) {
  const request = context.request;

  const jsonHeaders = {
    "Content-Type": "application/json"
  };

  try {
    const data = await request.formData();

    const honeypot = String(
  data.get("website") || ""
).trim();

if (honeypot) {
  console.warn("Honeypot submission rejected.");

  return new Response(
    JSON.stringify({
      success: false,
      error: "Unable to process this request."
    }),
    {
      status: 400,
      headers: jsonHeaders
    }
  );
}

    const name = String(data.get("name") || "").trim();
    const email = String(data.get("email") || "").trim();
    const subject = String(data.get("subject") || "").trim();
    const message = String(data.get("message") || "").trim();

    const turnstileToken = String(
      data.get("cf-turnstile-response") || ""
    ).trim();

    // ---------------------------------------------------------
    // Basic validation
    // ---------------------------------------------------------

    if (!name || !email || !message) {
      return new Response(
        JSON.stringify({
          success: false,
          error: "Please fill out all required fields."
        }),
        {
          status: 400,
          headers: jsonHeaders
        }
      );
    }

    // ---------------------------------------------------------
    // Turnstile
    // ---------------------------------------------------------

    if (!turnstileToken) {
      return new Response(
        JSON.stringify({
          success: false,
          error: "Please complete the security check and try again."
        }),
        {
          status: 400,
          headers: jsonHeaders
        }
      );
    }

    if (!context.env.TURNSTILE_SECRET) {
      console.error("TURNSTILE_SECRET is not configured.");

      return new Response(
        JSON.stringify({
          success: false,
          error: "The contact form is temporarily unavailable."
        }),
        {
          status: 500,
          headers: jsonHeaders
        }
      );
    }

    const turnstileResponse = await fetch(
      "https://challenges.cloudflare.com/turnstile/v0/siteverify",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          secret: context.env.TURNSTILE_SECRET,
          response: turnstileToken,
          remoteip:
            request.headers.get("CF-Connecting-IP") || undefined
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
          success: false,
          error: "Unable to verify the security check."
        }),
        {
          status: 502,
          headers: jsonHeaders
        }
      );
    }

    const turnstileResult =
      await turnstileResponse.json();

    if (!turnstileResult.success) {
      console.warn(
        "Turnstile validation failed:",
        turnstileResult["error-codes"] || []
      );

      return new Response(
        JSON.stringify({
          success: false,
          error: "The security check could not be verified."
        }),
        {
          status: 403,
          headers: jsonHeaders
        }
      );
    }

    // ---------------------------------------------------------
    // Zoho SMTP
    // ---------------------------------------------------------

    if (!context.env.ZOHO_SUPPORT_APP_PASSWORD) {
      console.error(
        "ZOHO_SUPPORT_APP_PASSWORD is not configured."
      );

      return new Response(
        JSON.stringify({
          success: false,
          error: "Email service is not configured."
        }),
        {
          status: 500,
          headers: jsonHeaders
        }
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
      const decoder = new TextDecoder();
      const encoder = new TextEncoder();

      async function readResponse() {
        let buffer = "";

        while (true) {
          const { value, done } = await reader.read();

          if (done) {
            throw new Error(
              "SMTP connection closed unexpectedly."
            );
          }

          buffer += decoder.decode(value);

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

      async function command(command, expectedCodes) {
        await writer.write(
          encoder.encode(command + "\r\n")
        );

        const code = await readResponse();

        if (!expectedCodes.includes(code)) {
          throw new Error(
            "Unexpected SMTP response: " + code
          );
        }

        return code;
      }

      // Greeting
      await readResponse();

      // EHLO
      await command(
        "EHLO yogawithjen.life",
        [250]
      );

      // Authentication
      await command(
        "AUTH LOGIN",
        [334]
      );

      await command(
        btoa("support@yogawithjen.life"),
        [334]
      );

      await command(
        btoa(context.env.ZOHO_SUPPORT_APP_PASSWORD),
        [235]
      );

      // Envelope
      await command(
        "MAIL FROM:<support@yogawithjen.life>",
        [250]
      );

      await command(
        "RCPT TO:<support@yogawithjen.life>",
        [250, 251]
      );

      await command(
        "DATA",
        [354]
      );

      // Prevent header injection
      const safeName =
        name.replace(/[\r\n]/g, " ");

      const safeEmail =
        email.replace(/[\r\n]/g, " ");

      const safeSubject =
        (subject || "Website Contact")
          .replace(/[\r\n]/g, " ");

      const safeMessage =
        message.replace(/\r?\n/g, "\r\n");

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
        "Name: " + safeName + "\r\n" +
        "Email: " + safeEmail + "\r\n" +
        "Subject: " + safeSubject + "\r\n" +
        "\r\n" +
        "Message:\r\n" +
        safeMessage +
        "\r\n.\r\n";

      await writer.write(
        encoder.encode(emailBody)
      );

      await readResponse();

      await writer.write(
        encoder.encode("QUIT\r\n")
      );

      await readResponse();

    } finally {
      try {
        reader.releaseLock();
      } catch {}

      try {
        writer.releaseLock();
      } catch {}

      socket.close();
    }

    return new Response(
      JSON.stringify({
        success: true
      }),
      {
        status: 200,
        headers: jsonHeaders
      }
    );

  } catch (error) {
    console.error(
      "Contact form error:",
      error
    );

    return new Response(
      JSON.stringify({
        success: false,
        error:
          "We could not send your message right now. Please try again later."
      }),
      {
        status: 502,
        headers: jsonHeaders
      }
    );
  }
}