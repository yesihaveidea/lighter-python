import { TransactionClient, TransactionSigner } from "../transactionClient";

type EnvConfig = {
  apiKey: string;
  accountIndex: number;
  apiKeyIndex: number;
  baseUrl: string;
  marketIndex: number;
  orderIndices: number[];
};

const DEFAULT_BASE_URL = "https://mainnet.zklighter.elliot.ai";

function requireNumber(value: string | undefined, name: string): number {
  if (!value) {
    throw new Error(`${name} is required`);
  }
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    throw new Error(`${name} must be a number`);
  }
  return parsed;
}

function parseOrderIndices(raw: string | undefined): number[] {
  if (!raw) {
    throw new Error("LIGHTER_ORDER_INDICES is required");
  }

  const indices = raw
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean)
    .map((entry) => Number(entry))
    .filter((entry) => Number.isFinite(entry));

  if (indices.length === 0) {
    throw new Error("LIGHTER_ORDER_INDICES must contain at least one number");
  }

  return indices;
}

function loadEnvConfig(): EnvConfig {
  const apiKey = process.env.LIGHTER_API_KEY;
  if (!apiKey) {
    throw new Error("LIGHTER_API_KEY is required");
  }

  return {
    apiKey,
    accountIndex: requireNumber(process.env.LIGHTER_ACCOUNT_INDEX, "LIGHTER_ACCOUNT_INDEX"),
    apiKeyIndex: requireNumber(process.env.LIGHTER_API_KEY_INDEX, "LIGHTER_API_KEY_INDEX"),
    baseUrl: process.env.LIGHTER_BASE_URL ?? DEFAULT_BASE_URL,
    marketIndex: Number(process.env.LIGHTER_MARKET_INDEX ?? "0"),
    orderIndices: parseOrderIndices(process.env.LIGHTER_ORDER_INDICES),
  };
}

function createSigner(): TransactionSigner {
  return {
    async signCreateOrder() {
      throw new Error("signCreateOrder is not implemented for this example");
    },
    async signCancelOrder() {
      throw new Error(
        "signCancelOrder is not implemented. Plug in a TransactionSigner from your signing library.",
      );
    },
  };
}

async function main(): Promise<void> {
  const config = loadEnvConfig();
  const signer = createSigner();

  const client = new TransactionClient({
    baseUrl: config.baseUrl,
    apiKey: config.apiKey,
    signer,
  });

  const [nonceResponse, nonceError] = await client.getNextNonce(
    config.accountIndex,
    config.apiKeyIndex,
  );

  if (nonceError || !nonceResponse) {
    throw new Error(nonceError ?? "Failed to fetch nonce");
  }

  const { api_key_index: apiKeyIndex, next_nonce: nextNonce } = nonceResponse;
  console.log("Next nonce", { apiKeyIndex, nextNonce });

  // Important: all transactions in a batch must use the same API key index and sequential nonces.
  const signedCancels = await Promise.all(
    config.orderIndices.map((orderIndex, offset) =>
      signer.signCancelOrder({
        marketIndex: config.marketIndex,
        orderIndex,
        apiKeyIndex,
        nonce: nextNonce + offset,
      }),
    ),
  );

  const txTypes = signedCancels.map((tx) => tx.txType);
  const txInfos = signedCancels.map((tx) => tx.txInfo);
  const txHashes = signedCancels.map((tx) => tx.txHash);

  console.log("Prepared batch", {
    apiKeyIndex,
    txTypes,
    txInfos,
    expectedHashes: txHashes,
  });

  const [batchResponse, batchError] = await client.sendTxBatch(txTypes, txInfos);
  if (batchError || !batchResponse) {
    throw new Error(batchError ?? "sendTxBatch failed");
  }

  console.log("Batch response", batchResponse);
}

main().catch((error) => {
  console.error("Batch cancel example failed", error);
  process.exitCode = 1;
});
