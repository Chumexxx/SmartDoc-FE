import { LiveKitRoom, VideoConference, AudioConference, RoomAudioRenderer } from '@livekit/components-react';
import '@livekit/components-styles';
import { LuPhone } from 'react-icons/lu';
import type { CallCredentials } from '../api/client';

/** Loaded on demand — LiveKit is large and most sessions never place a call. */
export default function CallRoom({ call, onDisconnected }: { call: CallCredentials; onDisconnected: () => void }) {
  return (
    <LiveKitRoom serverUrl={call.url} token={call.token} connect audio video={call.type === 'VIDEO'} onDisconnected={onDisconnected} options={{ adaptiveStream: true, dynacast: true }} className="flex-1">
      {call.type === 'VIDEO' ? <VideoConference /> : <div className="flex h-full flex-col items-center justify-center text-white"><LuPhone className="mb-4 text-5xl" /><AudioConference /></div>}
      <RoomAudioRenderer />
    </LiveKitRoom>
  );
}
