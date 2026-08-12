```js
export async function onRequest(context) {
  return new Response(
    JSON.stringify({
      success: true,
      message: "The /submit Cloudflare Function is working.",
      method: context.request.method,
      path: new URL(context.request.url).pathname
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
