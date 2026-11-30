import { redirect } from "next/navigation";
import RoomWithRoomId from "@/components/RoomWithRoomId";

async function Room({ params }: { params: Promise<{ slug: string }> }) {
  const slug = (await params).slug;
  // "/room/new" is the Collaborate link: show the create or join screen.
  if (slug === "new") redirect("/room");
  return <RoomWithRoomId slug={slug} />;
}

export default Room;
