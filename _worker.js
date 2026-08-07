export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // Decap CMS OAuth start
    if (url.pathname === "/oauth") {
      const githubUrl = new URL(
        "https://github.com/login/oauth/authorize"
      );

      githubUrl.searchParams.set(
        "client_id",
        env.GITHUB_CLIENT_ID
      );

      githubUrl.searchParams.set(
        "scope",
        "repo"
      );

      githubUrl.searchParams.set(
        "redirect_uri",
        "https://yogawithjen.life/oauth/callback"
      );

      return Response.redirect(githubUrl.toString(), 302);
    }

    // Decap CMS OAuth callback
    if (url.pathname === "/oauth/callback") {
      const code = url.searchParams.get("code");

      const response = await fetch(
        "https://github.com/login/oauth/access_token",
        {
          method: "POST",
          headers: {
            Accept: "application/json",
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            client_id: env.GITHUB_CLIENT_ID,
            client_secret: env.GITHUB_CLIENT_SECRET,
            code,
          }),
        }
      );

      const data = await response.json();

      return new Response(
        `
        <!doctype html>
        <html>
        <body>
        <script>
          (function() {
            const authData = ${JSON.stringify(data)};

            if (window.opener) {
              window.opener.postMessage(
                "authorization:" + JSON.stringify(authData),
                "*"
              );
            }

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

    // Serve normal website files
    return env.ASSETS.fetch(request);
  }
};
