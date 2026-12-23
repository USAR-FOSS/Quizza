import { RoomTheme } from "@/components/live/room-theme";
import { LoadingState } from "@/components/ui/loading-state";
export default function Loading() {
  return (
    <RoomTheme theme="grape" className="flex flex-1 flex-col">
      <main className="flex min-h-screen items-center justify-center">
        <LoadingState />
      </main>
    </RoomTheme>
  );
}
