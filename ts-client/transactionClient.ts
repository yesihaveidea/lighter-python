export type ApiResult<T> = Promise<[T | null, string | null]>;

export interface NextNonce {
  account_index: number;
  api_key_index: number;
  next_nonce: number;
}

export interface RespSendTx {
  code?: number;
  message?: string;
  tx_hash?: string;
}

export interface RespSendTxBatch {
  code?: number;
  message?: string;
  tx_hashes?: string[];
}

export interface SignedTx {
  txType: number;
  txInfo: string;
  txHash: string;
}

export interface TransactionSigner {
  signCreateOrder(params: CreateOrderParams): SignedTx | Promise<SignedTx>;
  signCancelOrder(params: CancelOrderParams): SignedTx | Promise<SignedTx>;
}

export interface CreateOrderParams {
  marketIndex: number;
  clientOrderIndex: number;
  baseAmount: number;
  price: number;
  isAsk: boolean;
  orderType: number;
  timeInForce: number;
  reduceOnly?: boolean;
  triggerPrice?: number;
  orderExpiry?: number;
  nonce: number;
  apiKeyIndex: number;
}

export interface CancelOrderParams {
  marketIndex: number;
  orderIndex: number;
  nonce: number;
  apiKeyIndex: number;
}

export interface CreateOrderResult {
  txType: number;
  txInfo: string;
  txHash: string;
  response: RespSendTx;
}

export interface CancelOrderResult {
  txType: number;
  txInfo: string;
  txHash: string;
  response: RespSendTx;
}

export interface TransactionClientOptions {
  baseUrl: string;
  apiKey?: string;
  apiKeyPrefix?: string;
  fetchFn?: typeof fetch;
  signer?: TransactionSigner;
}

export const DEFAULT_NONCE = -1;
export const DEFAULT_API_KEY_INDEX = 255;
export const NIL_TRIGGER_PRICE = 0;
export const DEFAULT_28_DAY_ORDER_EXPIRY = -1;

export class TransactionClient {
  private readonly baseUrl: string;
  private apiKey?: string;
  private readonly apiKeyPrefix: string;
  private readonly fetchFn: typeof fetch;
  private readonly signer?: TransactionSigner;

  constructor(options: TransactionClientOptions) {
    this.baseUrl = options.baseUrl.replace(/\/$/, "");
    this.apiKey = options.apiKey;
    this.apiKeyPrefix = options.apiKeyPrefix ?? "Bearer";
    this.fetchFn = options.fetchFn ?? fetch;
    this.signer = options.signer;
  }

  setApiKey(apiKey: string): void {
    this.apiKey = apiKey;
  }

  async getNextNonce(accountIndex: number, apiKeyIndex: number): ApiResult<NextNonce> {
    if (!Number.isFinite(accountIndex)) {
      return [null, "accountIndex is required"];
    }
    if (!Number.isFinite(apiKeyIndex)) {
      return [null, "apiKeyIndex is required"];
    }

    const params = new URLSearchParams({
      account_index: String(accountIndex),
      api_key_index: String(apiKeyIndex),
    });

    return this.requestJson<NextNonce>(`/api/v1/nextNonce?${params.toString()}`, {
      method: "GET",
    });
  }

  async sendTx(txType: number, txInfo: string, priceProtection = true): ApiResult<RespSendTx> {
    if (!Number.isFinite(txType)) {
      return [null, "txType is required"];
    }
    if (!txInfo) {
      return [null, "txInfo is required"];
    }

    const form = new FormData();
    form.set("tx_type", String(txType));
    form.set("tx_info", txInfo);
    form.set("price_protection", String(priceProtection));

    return this.requestJson<RespSendTx>("/api/v1/sendTx", {
      method: "POST",
      body: form,
    });
  }

  async sendTxBatch(
    txTypes: number[] | string,
    txInfos: string[] | string,
  ): ApiResult<RespSendTxBatch> {
    if (!txTypes || (Array.isArray(txTypes) && txTypes.length === 0)) {
      return [null, "txTypes is required"];
    }
    if (!txInfos || (Array.isArray(txInfos) && txInfos.length === 0)) {
      return [null, "txInfos is required"];
    }
    if (Array.isArray(txTypes) && Array.isArray(txInfos) && txTypes.length !== txInfos.length) {
      return [null, "txTypes and txInfos must have matching lengths"];
    }

    const form = new FormData();
    const typesPayload = Array.isArray(txTypes) ? JSON.stringify(txTypes) : txTypes;
    const infosPayload = Array.isArray(txInfos) ? JSON.stringify(txInfos) : txInfos;

    form.set("tx_types", typesPayload);
    form.set("tx_infos", infosPayload);

    return this.requestJson<RespSendTxBatch>("/api/v1/sendTxBatch", {
      method: "POST",
      body: form,
    });
  }

  async createOrder(params: CreateOrderParams): ApiResult<CreateOrderResult> {
    if (!this.signer) {
      return [null, "signer is required to create an order"];
    }

    const validationError = this.validateCreateOrder(params);
    if (validationError) {
      return [null, validationError];
    }

    const signed = await this.signer.signCreateOrder({
      ...params,
      reduceOnly: params.reduceOnly ?? false,
      triggerPrice: params.triggerPrice ?? NIL_TRIGGER_PRICE,
      orderExpiry: params.orderExpiry ?? DEFAULT_28_DAY_ORDER_EXPIRY,
    });

    const [response, error] = await this.sendTx(signed.txType, signed.txInfo);
    if (error || !response) {
      return [null, error ?? "sendTx failed"];
    }

    return [
      {
        txType: signed.txType,
        txInfo: signed.txInfo,
        txHash: signed.txHash,
        response,
      },
      null,
    ];
  }

  async cancelOrder(params: CancelOrderParams): ApiResult<CancelOrderResult> {
    if (!this.signer) {
      return [null, "signer is required to cancel an order"];
    }

    const validationError = this.validateCancelOrder(params);
    if (validationError) {
      return [null, validationError];
    }

    const signed = await this.signer.signCancelOrder(params);
    const [response, error] = await this.sendTx(signed.txType, signed.txInfo);
    if (error || !response) {
      return [null, error ?? "sendTx failed"];
    }

    return [
      {
        txType: signed.txType,
        txInfo: signed.txInfo,
        txHash: signed.txHash,
        response,
      },
      null,
    ];
  }

  private async requestJson<T>(path: string, init: RequestInit): ApiResult<T> {
    const response = await this.fetchFn(`${this.baseUrl}${path}`, {
      ...init,
      headers: {
        Accept: "application/json",
        ...this.authHeaders(),
        ...(init.headers ?? {}),
      },
    });

    const text = await response.text();
    if (!response.ok) {
      return [null, `HTTP ${response.status}: ${text || response.statusText}`];
    }

    if (!text) {
      return [null, "Empty response body"];
    }

    try {
      return [JSON.parse(text) as T, null];
    } catch (error) {
      return [null, `Invalid JSON response: ${String(error)}`];
    }
  }

  private authHeaders(): Record<string, string> {
    if (!this.apiKey) {
      return {};
    }

    return {
      Authorization: `${this.apiKeyPrefix} ${this.apiKey}`.trim(),
    };
  }

  private validateCreateOrder(params: CreateOrderParams): string | null {
    if (!Number.isFinite(params.marketIndex)) {
      return "marketIndex is required";
    }
    if (!Number.isFinite(params.clientOrderIndex)) {
      return "clientOrderIndex is required";
    }
    if (!Number.isFinite(params.baseAmount)) {
      return "baseAmount is required";
    }
    if (!Number.isFinite(params.price)) {
      return "price is required";
    }
    if (typeof params.isAsk !== "boolean") {
      return "isAsk is required";
    }
    if (!Number.isFinite(params.orderType)) {
      return "orderType is required";
    }
    if (!Number.isFinite(params.timeInForce)) {
      return "timeInForce is required";
    }
    if (!Number.isFinite(params.nonce)) {
      return "nonce is required";
    }
    if (!Number.isFinite(params.apiKeyIndex)) {
      return "apiKeyIndex is required";
    }
    return null;
  }

  private validateCancelOrder(params: CancelOrderParams): string | null {
    if (!Number.isFinite(params.marketIndex)) {
      return "marketIndex is required";
    }
    if (!Number.isFinite(params.orderIndex)) {
      return "orderIndex is required";
    }
    if (!Number.isFinite(params.nonce)) {
      return "nonce is required";
    }
    if (!Number.isFinite(params.apiKeyIndex)) {
      return "apiKeyIndex is required";
    }
    return null;
  }
}
