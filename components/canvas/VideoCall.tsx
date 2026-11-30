"use client";

import React, { useState, useRef, useEffect, useCallback } from 'react';
import type { ClientMessage, Peer, ServerMessage } from '@/lib/protocol';
import { Video, VideoOff, Mic, MicOff, PhoneOff, Users, Maximize2, Minimize2 } from 'lucide-react';

interface Participant {
    id: string;
    name: string;
    stream: MediaStream | null;
    isMuted: boolean;
    isVideoOff: boolean;
}

interface VideoCallProps {
    send: (message: ClientMessage) => void;
    subscribe: (listener: (message: ServerMessage) => void) => () => void;
    self: Peer;
    onClose: () => void;
}

// Generate random color for user
const getUserColor = (userId: string) => {
    const colors = ['#ff6b6b', '#4ecdc4', '#45b7d1', '#96ceb4', '#ffeaa7', '#dfe6e9', '#a29bfe', '#fd79a8'];
    const index = userId.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0) % colors.length;
    return colors[index];
};

// Individual video tile component
function VideoTile({ participant, isLocal, isMini }: { participant: Participant; isLocal?: boolean; isMini?: boolean }) {
    const videoRef = useRef<HTMLVideoElement>(null);

    useEffect(() => {
        if (videoRef.current && participant.stream) {
            videoRef.current.srcObject = participant.stream;
        }
    }, [participant.stream]);

    const initials = participant.name
        .split(' ')
        .map(n => n[0])
        .join('')
        .toUpperCase()
        .slice(0, 2);

    return (
        <div
            className={`relative rounded-xl overflow-hidden ${isMini ? 'w-32 h-24' : 'w-full h-full'
                } bg-gray-900 border border-white/10`}
        >
            {participant.stream && !participant.isVideoOff ? (
                <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted={isLocal}
                    className="w-full h-full object-cover"
                />
            ) : (
                <div
                    className="w-full h-full flex items-center justify-center"
                    style={{ backgroundColor: getUserColor(participant.id) + '20' }}
                >
                    <div
                        className="w-16 h-16 rounded-full flex items-center justify-center text-xl font-bold"
                        style={{ backgroundColor: getUserColor(participant.id) }}
                    >
                        {initials || '?'}
                    </div>
                </div>
            )}

            {/* Status indicators */}
            <div className="absolute bottom-2 left-2 flex items-center gap-2">
                <span className="px-2 py-1 rounded bg-black/50 text-xs text-white">
                    {isLocal ? 'You' : participant.name}
                </span>
                {participant.isMuted && (
                    <span className="p-1 rounded bg-red-500/80">
                        <MicOff size={12} />
                    </span>
                )}
            </div>
        </div>
    );
}

type Signal =
    | { description: RTCSessionDescriptionInit }
    | { candidate: RTCIceCandidateInit };

// Used if the server's list cannot be fetched
const FALLBACK_ICE: RTCConfiguration = {
    iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' },
    ],
};

export default function VideoCall({ send, subscribe, self, onClose }: VideoCallProps) {
    const userId = self.id;
    const [isInCall, setIsInCall] = useState(false);
    const [isExpanded, setIsExpanded] = useState(false);
    const [isMuted, setIsMuted] = useState(false);
    const [isVideoOff, setIsVideoOff] = useState(false);
    const [participants, setParticipants] = useState<Map<string, Participant>>(new Map());

    const localStream = useRef<MediaStream | null>(null);
    const peerConnections = useRef<Map<string, RTCPeerConnection>>(new Map());
    const pendingCandidates = useRef<Map<string, RTCIceCandidateInit[]>>(new Map());

    const rtcConfig = useRef<RTCConfiguration>(FALLBACK_ICE);

    // Start local media
    const startLocalMedia = async () => {
        try {
            return await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
        } catch (error) {
            console.error('Failed to get media:', error);
            // Try audio only
            try {
                const stream = await navigator.mediaDevices.getUserMedia({ video: false, audio: true });
                setIsVideoOff(true);
                return stream;
            } catch (audioError) {
                console.error('Failed to get audio:', audioError);
                return null;
            }
        }
    };

    const closePeer = useCallback((remoteId: string) => {
        peerConnections.current.get(remoteId)?.close();
        peerConnections.current.delete(remoteId);
        pendingCandidates.current.delete(remoteId);
        setParticipants(prev => {
            const updated = new Map(prev);
            updated.delete(remoteId);
            return updated;
        });
    }, []);

    // Create peer connection for a remote user
    const createPeerConnection = useCallback((remote: Peer) => {
        const existing = peerConnections.current.get(remote.id);
        if (existing) return existing;

        const pc = new RTCPeerConnection(rtcConfig.current);
        const stream = localStream.current;
        stream?.getTracks().forEach(track => pc.addTrack(track, stream));

        pc.onicecandidate = (event) => {
            if (event.candidate) {
                send({ type: 'signal', to: remote.id, data: { candidate: event.candidate.toJSON() } });
            }
        };

        pc.ontrack = (event) => {
            setParticipants(prev => new Map(prev).set(remote.id, {
                id: remote.id,
                name: remote.name,
                stream: event.streams[0],
                isMuted: false,
                isVideoOff: false,
            }));
        };

        peerConnections.current.set(remote.id, pc);
        return pc;
    }, [send]);

    // Join the call
    const joinCall = async () => {
        const stream = await startLocalMedia();
        if (!stream) return;
        localStream.current = stream;
        try {
            const response = await fetch('/api/ice');
            if (response.ok) rtcConfig.current = await response.json();
        } catch (error) {
            console.error('Using public STUN servers only', error);
        }
        setIsInCall(true);

        // Add self to participants
        setParticipants(new Map([[userId, {
            id: userId,
            name: self.name,
            stream,
            isMuted: false,
            isVideoOff: false,
        }]]));
    };

    const stopMedia = useCallback(() => {
        localStream.current?.getTracks().forEach(track => track.stop());
        localStream.current = null;
        peerConnections.current.forEach(pc => pc.close());
        peerConnections.current.clear();
        pendingCandidates.current.clear();
    }, []);

    // Leave the call
    const leaveCall = () => {
        send({ type: 'call:leave' });
        stopMedia();
        setParticipants(new Map());
        setIsInCall(false);
        onClose();
    };

    // Toggle mute
    const toggleMute = () => {
        if (localStream.current) {
            localStream.current.getAudioTracks().forEach(track => {
                track.enabled = isMuted;
            });
            setIsMuted(!isMuted);
        }
    };

    // Toggle video
    const toggleVideo = () => {
        if (localStream.current) {
            localStream.current.getVideoTracks().forEach(track => {
                track.enabled = isVideoOff;
            });
            setIsVideoOff(!isVideoOff);
        }
    };

    // Handle signaling messages. Members already in the call send offers to the newcomer.
    useEffect(() => {
        if (!isInCall) return;

        const flushCandidates = async (id: string, pc: RTCPeerConnection) => {
            for (const candidate of pendingCandidates.current.get(id) ?? []) {
                await pc.addIceCandidate(candidate);
            }
            pendingCandidates.current.delete(id);
        };

        const handle = async (message: ServerMessage) => {
            if (message.type === 'call:join') {
                const pc = createPeerConnection(message.from);
                await pc.setLocalDescription(await pc.createOffer());
                send({ type: 'signal', to: message.from.id, data: { description: pc.localDescription } });
            } else if (message.type === 'call:leave') {
                closePeer(message.from.id);
            } else if (message.type === 'presence') {
                const present = new Set(message.peers.map(p => p.id));
                for (const id of [...peerConnections.current.keys()]) {
                    if (!present.has(id)) closePeer(id);
                }
            } else if (message.type === 'signal') {
                const data = message.data as Signal;
                const id = message.from.id;
                if ('description' in data) {
                    const pc = createPeerConnection(message.from);
                    await pc.setRemoteDescription(data.description);
                    await flushCandidates(id, pc);
                    if (data.description.type === 'offer') {
                        await pc.setLocalDescription(await pc.createAnswer());
                        send({ type: 'signal', to: id, data: { description: pc.localDescription } });
                    }
                } else if ('candidate' in data) {
                    const pc = peerConnections.current.get(id);
                    if (pc?.remoteDescription) {
                        await pc.addIceCandidate(data.candidate);
                    } else {
                        pendingCandidates.current.set(id, [...(pendingCandidates.current.get(id) ?? []), data.candidate]);
                    }
                }
            }
        };

        const unsubscribe = subscribe((message) => {
            handle(message).catch(error => console.error('Call signaling failed', error));
        });
        // Announce only after the listener is ready.
        send({ type: 'call:join' });
        return unsubscribe;
    }, [isInCall, subscribe, send, createPeerConnection, closePeer]);

    // Cleanup on unmount
    useEffect(() => stopMedia, [stopMedia]);

    const participantArray = Array.from(participants.values());

    // Not in call - show join button
    if (!isInCall) {
        return (
            <div className="fixed bottom-20 right-4 z-50">
                <button
                    onClick={joinCall}
                    className="flex items-center gap-2 px-4 py-3 rounded-xl bg-gradient-to-r from-green-500 to-emerald-600 text-white font-medium shadow-lg hover:shadow-green-500/25 transition-all"
                >
                    <Video size={20} />
                    Start Video Call
                </button>
            </div>
        );
    }

    return (
        <div
            className={`fixed z-50 transition-all duration-300 ${isExpanded
                    ? 'inset-4 md:inset-8'
                    : 'bottom-20 right-4 w-80 h-60'
                }`}
        >
            <div className="w-full h-full glass rounded-2xl overflow-hidden flex flex-col">
                {/* Header */}
                <div className="flex items-center justify-between px-4 py-2 border-b border-white/10">
                    <div className="flex items-center gap-2">
                        <Users size={16} className="text-green-400" />
                        <span className="text-sm text-gray-300">
                            {participantArray.length} in call
                        </span>
                    </div>
                    <button
                        onClick={() => setIsExpanded(!isExpanded)}
                        className="p-1.5 rounded-lg hover:bg-white/10 transition-colors"
                    >
                        {isExpanded ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
                    </button>
                </div>

                {/* Video Grid */}
                <div className="flex-1 p-2 overflow-auto">
                    <div
                        className={`grid gap-2 h-full ${participantArray.length === 1
                                ? 'grid-cols-1'
                                : participantArray.length <= 4
                                    ? 'grid-cols-2'
                                    : 'grid-cols-3'
                            }`}
                    >
                        {participantArray.map((p) => (
                            <VideoTile
                                key={p.id}
                                participant={{
                                    ...p,
                                    isMuted: p.id === userId ? isMuted : p.isMuted,
                                    isVideoOff: p.id === userId ? isVideoOff : p.isVideoOff,
                                }}
                                isLocal={p.id === userId}
                            />
                        ))}
                    </div>
                </div>

                {/* Controls */}
                <div className="flex items-center justify-center gap-3 p-3 border-t border-white/10">
                    <button
                        onClick={toggleMute}
                        className={`p-3 rounded-full transition-colors ${isMuted
                                ? 'bg-red-500 text-white'
                                : 'bg-white/10 text-white hover:bg-white/20'
                            }`}
                    >
                        {isMuted ? <MicOff size={20} /> : <Mic size={20} />}
                    </button>
                    <button
                        onClick={toggleVideo}
                        className={`p-3 rounded-full transition-colors ${isVideoOff
                                ? 'bg-red-500 text-white'
                                : 'bg-white/10 text-white hover:bg-white/20'
                            }`}
                    >
                        {isVideoOff ? <VideoOff size={20} /> : <Video size={20} />}
                    </button>
                    <button
                        onClick={leaveCall}
                        className="p-3 rounded-full bg-red-500 text-white hover:bg-red-600 transition-colors"
                    >
                        <PhoneOff size={20} />
                    </button>
                </div>
            </div>
        </div>
    );
}
