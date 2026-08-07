export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // Start GitHub OAuth
    if (url.pathname === "/oauth") {
      const github = new URL(
        "https://github.com/login/oauth/authorize"
      );

      github.searchParams.set(
        "client_id",
        env.GITHUB_CLIENT_ID
      );

      github.searchParams.set(
        "scope",
        "repo"
      );

      github.searchParams.set(
        "redirect_uri",
        "https://yogawithjen.life/oauth/callback"
      );

      return Response.redirect(github.toString(), 302);
    }

    // Finish GitHub OAuth
    if (url.pathname === "/oauth/callback") {
      const code = url.searchParams.get("code");

      const tokenResponse = await fetch(
        "https://github.com/login/oauth/access_token",
        {
          method: "POST",
          headers: {
            Accept: "application/json",
          },
          body: new URLSearchParams({
            client_id: env.GITHUB_CLIENT_ID,
            client_secret: env.GITHUB_CLIENT_SECRET,
            code,
          }),
        }
      );

      const token = await tokenResponse.json();

      return new Response(
        `
        <!doctype html>
        <html>
        <body>
        <script>
          (function() {
            const message = "authorization:${JSON.stringify(token)}";

            window.opener.postMessage(
              message,
              "*"
            );

            window.close();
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

    return env.ASSETS.fetch(request);
  }
};
