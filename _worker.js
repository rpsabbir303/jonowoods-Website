export default {
  async fetch(request, env) {
    const url = new URL(request.url);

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

      return Response.redirect(github.toString(), 302);
    }

    // GitHub sends the authorization code here
    if (url.pathname === "/callback") {
      const code = url.searchParams.get("code");

      if (!code) {
        return new Response("Missing authorization code", {
          status: 400,
        });
      }

      const tokenResponse = await fetch(
        "https://github.com/login/oauth/access_token",
        {
          method: "POST",
          headers: {
            Accept: "application/json",
            "Content-Type": "application/x-www-form-urlencoded",
          },
          body: new URLSearchParams({
            client_id: env.GITHUB_CLIENT_ID,
            client_secret: env.GITHUB_CLIENT_SECRET,
            code,
          }),
        }
      );

      const data = await tokenResponse.json();

      if (!data.access_token) {
        return new Response(
          JSON.stringify(data),
          {
            status: 401,
            headers: {
              "Content-Type": "application/json",
            },
          }
        );
      }

      const content = {
        token: data.access_token,
        provider: "github",
      };

      return new Response(
        `
<!doctype html>
<html>
<body>
<script>
(function () {
  const message = ${JSON.stringify(
    `authorization:github:success:${JSON.stringify(content)}`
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
            "Content-Type": "text/html",
          },
        }
      );
    }

    // Normal website requests
    return env.ASSETS.fetch(request);
  },
};
