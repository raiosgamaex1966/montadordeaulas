import { desc } from "drizzle-orm";
import { db } from "@/db";
import { videos } from "@/db/schema";
import { VideoStudio } from "@/components/VideoStudio";
import { hasSpeechConfig } from "@/lib/speechFlags";

export const dynamic = "force-dynamic";

export default async function VideosPage() {
  const [rows, flags] = await Promise.all([db.select().from(videos).orderBy(desc(videos.id)), Promise.resolve(hasSpeechConfig())]);

  return (
    <VideoStudio
      initialVideos={rows.map((v) => ({
        id: v.id,
        name: v.name,
        origin: v.origin,
        file: v.file,
        durationSec: v.durationSec,
        width: v.width,
        height: v.height,
        sizeBytes: v.sizeBytes,
        hasAudio: v.hasAudio,
        thumb: v.thumb,
      }))}
      aiConfigured={flags.ai}
      ttsConfigured={flags.tts}
      transcribeConfigured={flags.transcribe}
    />
  );
}
