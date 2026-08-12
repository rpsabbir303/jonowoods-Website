export async function onRequestPost(context) {
  const request = context.request;

  const jsonHeaders = {
    "Content-Type": "application/json"
  };

  try {
    const data = await request.formData();

    const turnstileToken = String(
      data.get("cf-turnstile-response") || ""
    ).trim();

    if (!turnstileToken) {
      return new Response(
        JSON.stringify({
          success: false,
          error: "No Turnstile token was received."
        }),
        {
          status: 400,
          headers: jsonHeaders
        }
      );
    }

    if (!context.env.TURNSTILE_SECRET) {
      return new Response(
        JSON.stringify({
          success: false,
          error: "TURNSTILE_SECRET is not configured."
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
      return new Response(
        JSON.stringify({
          success: false,
          error: "Turnstile verification request failed."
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
      return new Response(
        JSON.stringify({
          success: false,
          error: "Turnstile verification failed.",
          codes: turnstileResult["error-codes"] || []
        }),
        {
          status: 403,
          headers: jsonHeaders
        }
      );
    }

    return new Response(
      JSON.stringify({
        success: true,
        message: "Turnstile verification passed.",
        action: turnstileResult.action || null,
        hostname: turnstileResult.hostname || null
      }),
      {
        status: 200,
        headers: jsonHeaders
      }
    );

  } catch (error) {
    console.error("Turnstile test error:", error);

    return new Response(
      JSON.stringify({
        success: false,
        error: "Server error during Turnstile test."
      }),
      {
        status: 500,
        headers: jsonHeaders
      }
    );
  }
}