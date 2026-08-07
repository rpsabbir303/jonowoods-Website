export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname.startsWith("/api/auth")) {
      const github = new URL(
        "https://github.com/login/oauth/authorize"
      );

      github.searchParams.set(
        "client_id",
        env.GITHUB_CLIENT_ID
      );

      github.searchParams.set(
        "redirect_uri",
        "https://yogawithjen.life/api/auth/callback"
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


    if (url.pathname === "/api/auth/callback") {
      const code = url.searchParams.get("code");

      const response = await fetch(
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

      const token = await response.json();

      return new Response(
        `
        <!doctype html>
        <html>
        <body>
        <script>
          window.opener.postMessage(
            "authorization:${JSON.stringify(token)}",
            "*"
          );

          window.close();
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
