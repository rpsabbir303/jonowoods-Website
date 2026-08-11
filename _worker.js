```js
export default {
  async fetch(request, env) {
    const url = new URL(request.url);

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

        const turnstileToken = String(
          data.get("cf-turnstile-response") || ""
        ).trim();

        // -------------------------------------------------------
        // Basic validation
        // -------------------------------------------------------
        if (!name || !email || !message) {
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
        // Require Turnstile
        // -------------------------------------------------------
        if (!turnstileToken) {
          return new Response(
            JSON.stringify({
              error: "Please complete the security check and try again."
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
          console.error("TURNSTILE_SECRET is not configured.");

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

        const turnstileResult = await turnstileResponse.json();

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
          !allowedHostnames.includes(turnstileResult.hostname)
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
          "https://zoho.com",
          {
            method: "POST",
            headers: {
              "Authorization": "Zoho-oauthtoken " + env.ZOHO_PASSWORD,
              "Content-Type": "application/json"
            },
            body: JSON.stringify({
              fromAddress: "support@yogawithjen.life",
              toAddress: "support@yogawithjen.life",
              subject:
                "🌐 New Website Contact Form Entry from " + name,
              content:
                "You received a message via your website contact form:\n\n" +
                "Name: " + name + "\n" +
                "Email: " + email + "\n" +
                "Subject: " + (subject || "Website Contact") + "\n\n" +
                "Message:\n" + message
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

      const data = await tokenResponse.json();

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
```
