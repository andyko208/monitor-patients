export type BizCrushConfig = {
  apiKey: string;
  baseUrl: string;
  timeoutMs: number;
};

export type ConversationTurn = {
  speaker: "agent" | "patient";
  text: string;
};

export type ArchiveResult = {
  meetingId: string;
  messageCount: number;
};

export type BizCrushUtterance = {
  text: string;
  confidence: number | null;
  speaker: string | null;
};

export type BizCrushPostSessionResult = {
  meetingId: string;
  summaryText: string;
  oneLiner: string;
  utterances: BizCrushUtterance[];
};

type BizCrushSocket = {
  readonly readyState: number;
  send(data: string | ArrayBuffer): void;
  close(): void;
  addEventListener(event: "open" | "message" | "error" | "close", handler: (event?: any) => void): void;
};

export type BizCrushSocketFactory = (url: string) => BizCrushSocket;

export class BizCrushError extends Error {
  readonly retryable: boolean;
  constructor(message: string, retryable = true) {
    super(message);
    this.name = "BizCrushError";
    this.retryable = retryable;
  }
}

const SOCKET_OPEN = 1;

function makeSttStreamUrl(config: BizCrushConfig): string {
  const url = new URL(config.baseUrl);
  url.protocol = url.protocol === "http:" ? "ws:" : "wss:";
  url.pathname = `${url.pathname.replace(/\/$/, "")}/stt/stream`;
  url.searchParams.set("api_key", config.apiKey);
  url.searchParams.set("format", "json");
  url.searchParams.set("reduce_noise", "true");
  return url.toString();
}

function postBizCrush(config: BizCrushConfig, path: string, body: unknown): Promise<Record<string, unknown>> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), config.timeoutMs);
  return fetch(`${config.baseUrl}${path}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-API-Key": config.apiKey,
    },
    body: JSON.stringify(body),
    signal: controller.signal,
  })
    .then(async (response) => {
      const raw = await response.text();

      if (!response.ok) {
        throw new BizCrushError(
          `BizCrush ${path} failed with ${response.status}: ${raw.slice(0, 200)}`,
          response.status >= 500 || response.status === 429,
        );
      }

      let parsed: unknown;
      try {
        parsed = JSON.parse(raw);
      } catch {
        throw new BizCrushError(`BizCrush ${path} returned non-JSON: ${raw.slice(0, 200)}`, false);
      }

      const record = (parsed && typeof parsed === "object" ? parsed : {}) as Record<string, unknown>;
      if (typeof record.error_message === "string" && record.error_message.length > 0) {
        throw new BizCrushError(`BizCrush ${path} error: ${record.error_message}`, false);
      }

      return record;
    })
    .catch((error) => {
      if (error instanceof BizCrushError) {
        throw error;
      }
      throw new BizCrushError(`BizCrush ${path} request error: ${(error as Error).message}`);
    })
    .finally(() => clearTimeout(timeout));
}

export class BizCrushLiveTranscriptionSession {
  private readonly finalChunks: BizCrushUtterance[] = [];
  private finalized = false;

  private constructor(
    private readonly config: BizCrushConfig,
    private readonly meetingId: string,
    private readonly socket: BizCrushSocket,
    private readonly closed: Promise<void>,
  ) {}

  static async start(
    config: BizCrushConfig,
    title: string,
    socketFactory: BizCrushSocketFactory = (url) => new WebSocket(url) as unknown as BizCrushSocket,
  ): Promise<BizCrushLiveTranscriptionSession> {
    const created = await postBizCrush(config, "/create-meeting", { title });
    const meeting = extractMeeting(created);
    if (!meeting.id) {
      throw new BizCrushError("BizCrush create-meeting did not return a meeting id", false);
    }

    const socket = socketFactory(makeSttStreamUrl(config));
    const opened = new Promise<void>((resolve, reject) => {
      socket.addEventListener("open", () => resolve());
      socket.addEventListener("error", () => reject(new BizCrushError("BizCrush STT stream failed to open")));
    });
    const closed = new Promise<void>((resolve) => {
      socket.addEventListener("close", () => resolve());
    });
    const session = new BizCrushLiveTranscriptionSession(config, meeting.id, socket, closed);
    socket.addEventListener("message", (event) => session.handleMessage(event?.data));

    await opened;
    socket.send(JSON.stringify({ encoding: "pcm16", session_id: meeting.id }));
    return session;
  }

  sendPcm(chunk: ArrayBuffer): void {
    if (this.finalized || this.socket.readyState !== SOCKET_OPEN || chunk.byteLength === 0) return;
    this.socket.send(chunk);
  }

  async finalize(): Promise<BizCrushPostSessionResult> {
    if (!this.finalized && this.socket.readyState === SOCKET_OPEN) {
      this.finalized = true;
      // Required by BizCrush Live STT: empty binary frame, then keep the socket
      // open until trailing finals arrive and the server closes it.
      this.socket.send(new ArrayBuffer(0));
    }

    await this.closed;
    await postBizCrush(this.config, "/summarize-meeting", {
      meeting_id: this.meetingId,
      send_email_to_participants: false,
    });
    const summaryPayload = await postBizCrush(this.config, "/get-meeting-summary", {
      meeting_id: this.meetingId,
      force_refresh: true,
    });
    const utterancePayload = await postBizCrush(this.config, "/get-transcript-utterances", {
      meeting_id: this.meetingId,
      last_updated_at: "1970-01-01T00:00:00Z",
      limit: 100,
      force_refresh: true,
    });

    const summaryText = extractSummaryText(summaryPayload);
    const oneLiner = extractOneLiner(summaryPayload);
    const utterances = extractUtterances(utterancePayload);
    return {
      meetingId: this.meetingId,
      summaryText,
      oneLiner,
      utterances: utterances.length > 0 ? utterances : this.finalChunks,
    };
  }

  private handleMessage(raw: unknown): void {
    if (typeof raw !== "string") return;
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      return;
    }
    const chunk = (parsed as { chunk?: Record<string, unknown> }).chunk;
    if (!chunk || chunk.is_final !== true || typeof chunk.text !== "string" || !chunk.text.trim()) return;
    this.finalChunks.push({
      text: chunk.text.trim(),
      confidence: typeof chunk.confidence === "number" ? chunk.confidence : null,
      speaker: typeof chunk.speaker === "string" ? chunk.speaker : null,
    });
  }
}

/**
 * Archives a check-in conversation to BizCrush as meeting messages.
 *
 * NOTE: BizCrush's `summarize-meeting` only summarizes audio-derived transcripts
 * (live or post-transcription); text pushed via `send-meeting-message` is stored
 * but never feeds the summary (verified against the live API — summarize returns
 * "No transcripts found" even after messages are accepted). So BizCrush is used
 * purely as a conversation archive here; the clinical summary is produced by
 * Gemini. See src/gemini/summarizer.ts.
 *
 * Flow: create-meeting -> send-meeting-message (MT_TEXT, per turn).
 */
export class BizCrushArchiveClient {
  constructor(private readonly config: BizCrushConfig) {}

  async archiveSession(input: { title: string; turns: ConversationTurn[] }): Promise<ArchiveResult> {
    const created = await this.post("/create-meeting", { title: input.title });
    const meeting = extractMeeting(created);
    if (!meeting.id || !meeting.senderId) {
      throw new BizCrushError(
        "BizCrush create-meeting did not return a meeting id and host user id",
        false,
      );
    }

    let messageCount = 0;
    for (const turn of input.turns) {
      await this.post("/send-meeting-message", {
        meeting_message: {
          meeting_id: meeting.id,
          sender_id: meeting.senderId,
          type: "MT_TEXT",
          text: `${turn.speaker === "patient" ? "Patient" : "Assistant"}: ${turn.text}`,
        },
      });
      messageCount += 1;
    }

    return { meetingId: meeting.id, messageCount };
  }

  private async post(path: string, body: unknown): Promise<Record<string, unknown>> {
    return postBizCrush(this.config, path, body);
  }
}

function extractMeeting(payload: Record<string, unknown>): { id: string | null; senderId: string | null } {
  const meeting = payload.meeting as Record<string, unknown> | undefined;
  const id = (meeting?.id ?? payload.id ?? payload.meeting_id) as unknown;
  const participants = meeting?.participant_ids as unknown;
  const senderId = (meeting?.host_user_id ??
    (Array.isArray(participants) ? participants[0] : undefined)) as unknown;
  return {
    id: typeof id === "string" ? id : null,
    senderId: typeof senderId === "string" ? senderId : null,
  };
}

function extractSummaryText(payload: Record<string, unknown>): string {
  const summary = payload.summary as Record<string, unknown> | undefined;
  const candidates = [
    summary?.markdown_body,
    summary?.summary_text,
    summary?.text,
    payload.markdown_body,
    payload.summary_text,
    payload.text,
  ];
  const value = candidates.find((candidate) => typeof candidate === "string" && candidate.trim());
  if (typeof value !== "string") {
    throw new BizCrushError("BizCrush summary response did not include summary text", false);
  }
  return value.trim();
}

function extractOneLiner(payload: Record<string, unknown>): string {
  const summary = payload.summary as Record<string, unknown> | undefined;
  const candidates = [
    summary?.one_liner,
    payload.one_liner,
  ];
  const value = candidates.find((candidate) => typeof candidate === "string" && candidate.trim());
  if (typeof value !== "string") {
    throw new BizCrushError("BizCrush summary response did not include one_liner summary", false);
  }
  return value.trim();
}

function extractUtterances(payload: Record<string, unknown>): BizCrushUtterance[] {
  const raw = (payload.utterances ?? payload.transcripts ?? payload.items) as unknown;
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item) => {
      const record = item && typeof item === "object" ? (item as Record<string, unknown>) : {};
      const text = record.transcript ?? record.text;
      if (typeof text !== "string" || !text.trim()) return null;
      return {
        text: text.trim(),
        confidence: typeof record.confidence === "number" ? record.confidence : null,
        speaker: typeof record.speaker === "string" ? record.speaker : null,
      };
    })
    .filter((item): item is BizCrushUtterance => item !== null);
}
