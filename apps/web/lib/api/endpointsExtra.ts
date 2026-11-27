/** Additional typed API route helpers (consents, earnings, datasets, licences, dashboard). */
import type {
  ConsentRecord,
  ConsentRequest,
  Dataset,
  EpisodeMeta,
  Licence,
  RoyaltyEvent,
} from "@parampara/contracts";
import { unwrap } from "./client";
import type { ApiClient } from "./client";

type RawApi = {
  GET: (p: string) => Promise<{ data?: unknown; error?: unknown; response: Response }>;
  POST: (p: string, o?: unknown) => Promise<{ data?: unknown; error?: unknown; response: Response }>;
};

export interface MyConsentsData {
  records: ConsentRecord[];
  effective_by_clip: Record<string, string[]>;
}

export interface VerifyChainData {
  ok: boolean;
  length: number;
  head_hash: string;
  first_bad_seq: number | null;
}

export interface EarningsData {
  total_paise: number;
  royalty_events: RoyaltyEvent[];
}

export interface DatasetDetailData {
  dataset: Dataset;
  episodes: EpisodeMeta[];
  data_card_md: string;
}

export interface EpisodePreviewData {
  video_url: string;
  keypoints_url: string;
  segments: Array<{ step_id: string | null; type: string; t_ms: number }>;
}

export async function getMyConsents(api: ApiClient): Promise<MyConsentsData> {
  return unwrap(await (api as unknown as RawApi).GET("/v1/consents/me")) as MyConsentsData;
}

export async function createConsent(api: ApiClient, body: ConsentRequest): Promise<ConsentRecord> {
  return unwrap(await (api as unknown as RawApi).POST("/v1/consents", { body })) as ConsentRecord;
}

export async function verifyConsentChain(api: ApiClient): Promise<VerifyChainData> {
  return unwrap(await (api as unknown as RawApi).GET("/v1/consents/verify-chain")) as VerifyChainData;
}

export async function getMyEarnings(api: ApiClient): Promise<EarningsData> {
  return unwrap(await (api as unknown as RawApi).GET("/v1/earnings/me")) as EarningsData;
}

export async function listDatasets(api: ApiClient): Promise<Dataset[]> {
  return (unwrap(await (api as unknown as RawApi).GET("/v1/datasets")) as { items: Dataset[] }).items;
}

export async function getDatasetDetail(api: ApiClient, datasetId: string): Promise<DatasetDetailData> {
  return unwrap(await (api as unknown as RawApi).GET(`/v1/datasets/${datasetId}`)) as DatasetDetailData;
}

export async function getEpisodePreview(
  api: ApiClient,
  datasetId: string,
  episodeIndex: number,
): Promise<EpisodePreviewData> {
  return unwrap(
    await (api as unknown as RawApi).GET(`/v1/datasets/${datasetId}/episodes/${episodeIndex}/preview`),
  ) as EpisodePreviewData;
}

export async function purchaseLicence(
  api: ApiClient,
  body: {
    dataset_id: string;
    buyer_org_id: string;
    scope: "robotics_research" | "robotics_commercial";
    price_paise: number;
  },
): Promise<{ licence: Licence }> {
  return unwrap(await (api as unknown as RawApi).POST("/v1/licences", { body })) as { licence: Licence };
}
