# TypeScript batch cancel example

This folder contains a minimal TypeScript example that signs multiple cancel transactions and submits them in a single `/api/v1/sendTxBatch` call.

## Prerequisites

- Node.js 18+ (for built-in `fetch` and `FormData`).
- A TransactionSigner implementation (for example, a WASM or native binding that wraps `lighter-go`).

## Environment variables

| Variable | Description | Example |
| --- | --- | --- |
| `LIGHTER_API_KEY` | API key JWT used for `Authorization: Bearer` | `eyJhbGciOiJI...` |
| `LIGHTER_ACCOUNT_INDEX` | Account index to fetch the nonce | `1` |
| `LIGHTER_API_KEY_INDEX` | API key index to use for all batch txs | `2` |
| `LIGHTER_ORDER_INDICES` | Comma-separated order indices to cancel | `1001,1002` |
| `LIGHTER_MARKET_INDEX` | Market index (0 for ETH perp, 2048 for spot ETH) | `0` |
| `LIGHTER_BASE_URL` | Base URL for the API (optional) | `https://mainnet.zklighter.elliot.ai` |

## Usage

```bash
LIGHTER_API_KEY=... \
LIGHTER_ACCOUNT_INDEX=1 \
LIGHTER_API_KEY_INDEX=2 \
LIGHTER_ORDER_INDICES=1001,1002 \
LIGHTER_MARKET_INDEX=0 \
node --loader ts-node/esm ts-client/examples/send_batch_cancel_tx.ts
```

> If you do not have `ts-node` installed, you can run with `tsx` or compile the file with `tsc`.

## Where to get an API key

Use the Python setup script in `examples/system_setup.py` to create an API key and API key index, following the instructions in `examples/README.md`.
