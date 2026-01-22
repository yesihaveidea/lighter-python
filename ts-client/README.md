# Lighter TypeScript Transaction Client

This folder provides a minimal TypeScript client for creating and canceling orders via API-key authentication.
It mirrors the Python flow for `sendTx`/`sendTxBatch`, including nonce lookup and transaction signing.

## Authentication

The API expects a bearer token in the `Authorization` header. Set it via the `apiKey` option or `setApiKey`:

```ts
const client = new TransactionClient({
  baseUrl: "https://mainnet.zklighter.elliot.ai",
  apiKey: "<jwt-token>",
});
```

This produces the header `Authorization: Bearer <jwt-token>` by default.

## Signing dependency

The TypeScript client expects a signer implementation that can generate signed transaction payloads.
The Python SDK uses native signers compiled from the Go implementation in
[elliottech/lighter-go](https://github.com/elliottech/lighter-go). You can wrap those signers
(e.g., via WASM or a native binding) and pass an object that implements `TransactionSigner`.

```ts
const client = new TransactionClient({
  baseUrl: "https://mainnet.zklighter.elliot.ai",
  apiKey: "<jwt-token>",
  signer,
});
```

See `TransactionSigner` in `transactionClient.ts` for the required interface.
