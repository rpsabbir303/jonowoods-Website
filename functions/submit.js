```js
export async function onRequest(context) {
  const request = context.request;

  return new Response(
    JSON.stringify({
      success: true,
      message: "The /submit Cloudflare Function is working.",
      method: request.method,
      path: new URL(request.url).pathname
    }),
    {
      status: 200,
      headers: {
        "Content-Type": "application/json"
      }
    }
  );
}
```
