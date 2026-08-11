```js
export async function onRequestPost(context) {
  const request = context.request;

  const jsonHeaders = {
    "Content-Type": "application/json"
  };

  // Only allow POST requests
  if (request.method !== "POST") {
    return new Response(
      JSON.stringify({
        error: "Method not allowed."
      }),
      {
        status: 405,
        headers: {
          ...jsonHeaders,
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

    const turnstileToken = String(
      data.get("cf-turnstile-response") || ""
    ).trim();

    // Basic form validation
    if (!name || !email || !message) {
      return new Response(
        JSON.stringify({
          error: "Please fill out all required fields."
        }),
        {
          status: 400,
          headers: jsonHeaders
        }
      );
    }

    // Turnstile token is required
    if (!turnstileToken) {
      return new Response(
        JSON.stringify({
          error: "Please complete the security check and try again."
        }),
        {
          status: 400,
          headers: jsonHeaders
        }
      );
    }

    // Make sure the Turnstile secret exists
    if (!context.env.TURNSTILE_SECRET) {
      console.error("TURNSTILE_SECRET is not configured.");

      return new Response(
        JSON.stringify({
          error: "The contact form is temporarily unavailable. Please try again later."
        }),
        {
          status: 500,
          headers: jsonHeaders
        }
      );
    }

    // Verify Turnstile with Cloudflare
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
          error: "Unable to verify the security check. Please try again."
        }),
        {
          status: 502,
          headers: jsonHeaders
        }
      );
    }

    const turnstileResult = await turnstileResponse.json();

    // Reject failed Turnstile validation
    if (!turnstileResult.success) {
      console.warn(
        "Turnstile validation failed:",
        turnstileResult["error-codes"] || []
      );

      return new Response(
        JSON.stringify({
          error: "The security check could not be verified. Please try again."
        }),
        {
          status: 403,
          headers: jsonHeaders
        }
      );
    }

    // Confirm the token belongs to the contact form
    if (turnstileResult.action !== "contact") {
      console.warn(
        "Unexpected Turnstile action:",
        turnstileResult.action
      );

      return new Response(
        JSON.stringify({
          error: "The security check could not be verified. Please try again."
        }),
        {
          status: 403,
          headers: jsonHeaders
        }
      );
    }

    // Confirm the authorized hostname
    const allowedHostnames = [
      "yogawithjen.life",
      "www.yogawithjen.life"
    ];

    if (
      turnstileResult.hostname &&
      !allowedHostnames.includes(turnstileResult.hostname)
    ) {
      console.warn(
        "Unexpected Turnstile hostname:",
        turnstileResult.hostname
      );

      return new Response(
        JSON.stringify({
          error: "The security check could not be verified. Please try again."
        }),
        {
          status: 403,
          headers: jsonHeaders
        }
      );
    }

    // ---------------------------------------------------------
    // Turnstile passed.
    //
    // Existing Zoho delivery code preserved for this test.
    // ---------------------------------------------------------

    const response = await fetch("https://zoho.com", {
      method: "POST",

      headers: {
        "Authorization": `Zoho-oauthtoken ${context.env.ZOHO_PASSWORD}`,
        "Content-Type": "application/json"
      },

      body: JSON.stringify({
        fromAddress: "support@yogawithjen.life",
        toAddress: "support@yogawithjen.life",
        subject:
          `🌐 New Website Contact Form Entry from ${name}`,
        content:
          `You received a message via your website contact form:\n\n` +
          `Name: ${name}\n` +
          `Email: ${email}\n` +
          `Subject: ${subject || "Website Contact"}\n\n` +
          `Message:\n${message}`
      })
    });

    if (!response.ok) {
      console.error(
        "Zoho delivery failed:",
        response.status
      );

      return new Response(
        JSON.stringify({
          error: "We could not send your message right now. Please try again later."
        }),
        {
          status: 502,
          headers: jsonHeaders
        }
      );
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

  } catch (err) {
    console.error(
      "Contact form error:",
      err
    );

    return new Response(
      JSON.stringify({
        error: "Something went wrong while sending your message. Please try again later."
      }),
      {
        status: 500,
        headers: jsonHeaders
      }
    );
  }
}
```
