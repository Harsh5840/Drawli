"use client";

import { useState, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import CanvasEngine from "@/components/canvas/CanvasEngine";
import { Radio, Users, Copy, Check, X, Loader2 } from "lucide-react";
import { createRoom } from "@/actions/room";
import toast from "react-hot-toast";
import { getCurrentUser } from "@/actions/user";
import type { ConnectionStatus } from "@/hooks/useRoomSocket";

export default function DrawPage() {
     const router = useRouter();
     const [isConnecting, setIsConnecting] = useState(false);
     const [roomSlug, setRoomSlug] = useState<string | null>(null);
     const [session, setSession] = useState<{ status: ConnectionStatus; peerCount: number }>({ status: "idle", peerCount: 0 });
     const [copied, setCopied] = useState(false);
     const [showLivePanel, setShowLivePanel] = useState(false);
     const [liveSlug, setLiveSlug] = useState<string | null>(null);
     const slugRef = useRef<string | null>(null);
     const announced = useRef<string | null>(null);

     const isLive = roomSlug !== null && liveSlug === roomSlug;

     const handleSessionChange = useCallback((next: { status: ConnectionStatus; peerCount: number }) => {
          setSession(next);
          const slug = slugRef.current;
          if (!slug) return;
          if (next.status === "connected" && announced.current !== slug) {
               announced.current = slug;
               setLiveSlug(slug);
               setIsConnecting(false);
               setShowLivePanel(true);
               toast.success('You are now live! Share the link to collaborate.');
          }
          if (next.status === "error") {
               slugRef.current = null;
               announced.current = null;
               setRoomSlug(null);
               setIsConnecting(false);
               toast.error('Failed to connect. Is the server running?');
          }
     }, []);

     // Go Live - Create room and connect WebSocket
     const handleGoLive = async () => {
          setIsConnecting(true);

          if (!(await getCurrentUser())) {
               setIsConnecting(false);
               toast.error('Please sign in to go live');
               router.push('/signin');
               return;
          }

          const room = await createRoom({});
          if (!room) {
               setIsConnecting(false);
               return;
          }
          slugRef.current = room.slug;
          setRoomSlug(room.slug);
     };

     // End live session
     const handleEndLive = () => {
          slugRef.current = null;
          announced.current = null;
          setLiveSlug(null);
          setRoomSlug(null);
          setShowLivePanel(false);
          toast.success('Live session ended');
     };

     // Copy share link
     const handleCopyLink = () => {
          const link = `${window.location.origin}/room/${roomSlug}`;
          navigator.clipboard.writeText(link);
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
          toast.success('Link copied to clipboard!');
     };

     return (
          <>
               <CanvasEngine
                    roomId={roomSlug ?? undefined}
                    onSessionChange={handleSessionChange}
               />

               {/* Go Live Button - Fixed position */}
               {!isLive && (
                    <button
                         onClick={handleGoLive}
                         disabled={isConnecting}
                         className="fixed top-4 left-4 z-50 flex items-center gap-2 px-4 py-2.5 rounded-xl font-medium transition-all
            bg-gradient-to-r from-red-500 to-pink-600 text-white
            hover:shadow-lg hover:shadow-red-500/25 hover:scale-105
            disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100"
                    >
                         {isConnecting ? (
                              <>
                                   <Loader2 className="w-4 h-4 animate-spin" />
                                   Connecting...
                              </>
                         ) : (
                              <>
                                   <Radio className="w-4 h-4" />
                                   Go Live
                              </>
                         )}
                    </button>
               )}

               {/* Live Panel - Shows when live */}
               {isLive && showLivePanel && (
                    <div className="fixed top-4 left-4 z-50 glass rounded-xl p-4 animate-slide-down min-w-[280px]">
                         {/* Header */}
                         <div className="flex items-center justify-between mb-3">
                              <div className="flex items-center gap-2">
                                   <div className="w-3 h-3 rounded-full bg-red-500 animate-pulse" />
                                   <span className="font-medium text-white">Live</span>
                              </div>
                              <button
                                   onClick={() => setShowLivePanel(false)}
                                   className="p-1 rounded hover:bg-white/10 text-gray-400 hover:text-white"
                              >
                                   <X size={16} />
                              </button>
                         </div>

                         {/* Share Link */}
                         <div className="mb-3">
                              <label className="text-xs text-gray-400 mb-1 block">Share this link</label>
                              <div className="flex gap-2">
                                   <input
                                        type="text"
                                        readOnly
                                        value={`${typeof window !== 'undefined' ? window.location.origin : ''}/room/${roomSlug}`}
                                        className="flex-1 px-3 py-2 bg-black/30 rounded-lg text-sm text-gray-300 border border-white/10"
                                   />
                                   <button
                                        onClick={handleCopyLink}
                                        className={`px-3 rounded-lg transition-colors ${copied ? 'bg-green-500/20 text-green-400' : 'bg-white/10 text-white hover:bg-white/20'
                                             }`}
                                   >
                                        {copied ? <Check size={18} /> : <Copy size={18} />}
                                   </button>
                              </div>
                         </div>

                         {/* Collaborators */}
                         <div className="flex items-center justify-between text-sm text-gray-400 mb-3">
                              <div className="flex items-center gap-2">
                                   <Users size={14} />
                                   <span>
                                        {session.peerCount === 0
                                             ? "Waiting for collaborators..."
                                             : `${session.peerCount} collaborator${session.peerCount === 1 ? "" : "s"} connected`}
                                   </span>
                              </div>
                         </div>

                         {/* End Session */}
                         <button
                              onClick={handleEndLive}
                              className="w-full py-2 rounded-lg bg-red-500/20 text-red-400 hover:bg-red-500/30 transition-colors text-sm font-medium"
                         >
                              End Live Session
                         </button>
                    </div>
               )}

               {/* Minimized Live Indicator */}
               {isLive && !showLivePanel && (
                    <button
                         onClick={() => setShowLivePanel(true)}
                         className="fixed top-4 left-4 z-50 flex items-center gap-2 px-3 py-2 rounded-xl glass text-white hover:bg-white/10 transition-colors"
                    >
                         <div className="w-2.5 h-2.5 rounded-full bg-red-500 animate-pulse" />
                         <span className="text-sm font-medium">Live</span>
                    </button>
               )}
          </>
     );
}