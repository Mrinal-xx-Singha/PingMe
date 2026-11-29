import React, { useRef, useState, useEffect } from 'react';
import { useChatStore } from '../store/useChatStore';
import { X } from "lucide-react";
import ReactPlayer from "react-player";

const WatchParty = () => {
    const { selectedUser, activeVideoUrl, videoAction, videoTime, syncVideo, endWatchParty, watchPartyGroupId } = useChatStore();
    const playerRef = useRef(null);
    const [playing, setPlaying] = useState(true);

    const isRemoteUpdate = useRef(false)

    // Sync incoming socket events with our local player
    useEffect(() => {
        if (!videoAction) return
        isRemoteUpdate.current = true

        if (videoAction === "pause") setPlaying(false);
        if (videoAction === "play") setPlaying(true);
        if (videoAction === "seek" && playerRef.current) {
            // v3 SYNTAX: We use .currentTime instead of .seekTo()
            if (Math.abs(playerRef.current.currentTime - videoTime) > 2) {
                playerRef.current.currentTime = videoTime;
            }
        }
        const timer = setTimeout(() => { isRemoteUpdate.current = false }, 300)

        return () => clearTimeout(timer)
    }, [videoAction, videoTime]);

    if (!activeVideoUrl || !selectedUser) return null;
    // If the chat we are looking at is not the group where the party started, hide the video!
    if (selectedUser._id !== watchPartyGroupId) return null

    return (
        <div className='w-full bg-base-300 p-3 flex flex-col gap-2 shadow-xl z-20 border-b border-base-100'>
            <div className="flex justify-between items-center px-1">
                <span className="font-bold text-sm text-primary flex items-center gap-2">
                    <span className="animate-pulse">🔴</span> Live Watch Party
                </span>
                <button
                    onClick={() => endWatchParty(selectedUser._id)}
                    className='btn btn-xs btn-circle btn-ghost text-error hover:bg-error/20'
                >
                    <X size={16} />
                </button>
            </div>

            {/* The Video Player */}
            <div className="w-full aspect-video bg-black rounded-lg overflow-hidden shadow-inner">
                <ReactPlayer
                    ref={playerRef}
                    src={activeVideoUrl}
                    width="100%"
                    height="100%"
                    playing={playing}
                    controls={true}

                    onPlay={() => {
                        setPlaying(true);
                        if (!isRemoteUpdate.current) {

                            syncVideo(selectedUser._id, 'play', playerRef.current?.currentTime || 0);
                        }
                    }}
                    onPause={() => {
                        setPlaying(false);
                        if (!isRemoteUpdate.current) {

                            syncVideo(selectedUser._id, "pause", playerRef.current?.currentTime || 0);
                        }
                    }}
                    onSeeked={() => {
                        if (!isRemoteUpdate.current) {

                            syncVideo(selectedUser._id, 'seek', playerRef.current?.currentTime || 0);
                        }
                    }}
                />
            </div>
        </div>
    );
};

export default WatchParty;