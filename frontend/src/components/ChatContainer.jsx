import React, { useEffect, useRef, useCallback } from "react";
import { useChatStore } from "../store/useChatStore";
import ChatHeader from "./ChatHeader";
import MessageInput from "./MessageInput";
import MessageSkeleton from "./skeletons/MessageSkeleton";
import { useAuthStore } from "../store/useAuthStore";
import { formatMessageTime, formatDateSeparator } from "../lib/utils";
import WatchParty from "./WatchParty";
import LinkPreviewCard from "./LinkPreviewCard";
import { Check, CheckCheck, Pencil, Trash2 } from "lucide-react"

const highlightMatch = (text, query) => {
  if (!query || !query.trim() || !text) return text;
  const regex = new RegExp(`(${query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})`, "gi");
  const parts = text.split(regex);

  return parts.map((part, i) =>
    part.toLowerCase() === query.trim().toLowerCase() ? (
      <span key={i} className="bg-yellow-400 text-black px-0.5 rounded font-medium">
        {part}
      </span>
    ) : (
      part
    )
  );
};

const AVAILABLE_EMOJIS = ["👍", "❤️", "😂", "😮", "🔥"]



const ChatContainer = () => {
  const {
    messages,
    getMessages,
    loadMoreMessages,
    isMessagesLoading,
    isLoadingMoreMessages,
    hasMoreMessages,
    selectedUser,
    subscribeToMessages,
    subscribeToTyping,
    unsubscribeFromTyping,
    unsubscribeFromMessages,
    subscribeToPresence,
    unsubscribeFromPresence,
    emitViewingChat,
    emitLeftChat,
    searchQuery,
    reactToMessage,
    deleteMessage,
    editMessage
  } = useChatStore();

  const { authUser, onlineUsers, socket } = useAuthStore();

  const [deleteMenuId, setDeleteMenuId] = React.useState(null)
  const [editingId, setEditingId] = React.useState(null)
  const [editText, setEditText] = React.useState("")

  // Ref to scroll to on initial load / new real-time message
  const messageEndRef = useRef(null);
  // Sentinel div at the top of the message list — triggers Intersection Observer
  const topSentinelRef = useRef(null);
  // Track whether this is the first render for a given conversation
  const isInitialLoad = useRef(true);
  // Keep track of the scroll container to restore position after prepend
  const scrollContainerRef = useRef(null);

  // Fetch messages and set up socket subscription when selected user changes
  useEffect(() => {
    isInitialLoad.current = true;
    getMessages(selectedUser._id);
    subscribeToTyping()
    subscribeToMessages();
    subscribeToPresence();
    emitViewingChat(selectedUser._id, selectedUser.isGroup)

    return () => {
      unsubscribeFromMessages();
      unsubscribeFromTyping()
      unsubscribeFromPresence()
      emitLeftChat(selectedUser._id, selectedUser.isGroup)
    }
  }, [selectedUser._id, getMessages, subscribeToMessages, unsubscribeFromMessages, subscribeToTyping, unsubscribeFromTyping, socket]);

  // Scroll to bottom on initial load OR when a new real-time message arrives
  useEffect(() => {
    if (!messages || messages.length === 0) return;

    if (isInitialLoad.current) {
      // Jump instantly to the bottom so the chat opens at the latest message
      messageEndRef.current?.scrollIntoView({ behavior: "instant" });
      isInitialLoad.current = false;
    } else if (!isLoadingMoreMessages) {
      // A new real-time message arrived — smooth scroll to bottom
      messageEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, isLoadingMoreMessages]);

  // IntersectionObserver — fires when the top sentinel enters the viewport
  const handleTopSentinel = useCallback(
    (entries) => {
      const [entry] = entries;
      if (entry.isIntersecting && hasMoreMessages && !isLoadingMoreMessages) {
        const container = scrollContainerRef.current;
        // Capture scroll height before prepend so we can restore position
        const prevScrollHeight = container ? container.scrollHeight : 0;

        loadMoreMessages(selectedUser._id).then(() => {
          if (container) {
            // Restore scroll position so the viewport doesn't jump to top
            container.scrollTop = container.scrollHeight - prevScrollHeight;
          }
        });
      }
    },
    [hasMoreMessages, isLoadingMoreMessages, loadMoreMessages, selectedUser._id]
  );

  useEffect(() => {
    const sentinel = topSentinelRef.current;
    if (!sentinel) return;

    const observer = new IntersectionObserver(handleTopSentinel, {
      root: scrollContainerRef.current,
      threshold: 0.1,
    });
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [handleTopSentinel]);

  if (isMessagesLoading) {
    return (
      <div className="flex-1 flex flex-col overflow-hidden">
        <ChatHeader />
        <MessageSkeleton />
        <MessageInput />
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      <ChatHeader />

      <WatchParty />
      {/* Scrollable message list */}
      <div
        ref={scrollContainerRef}
        className="flex-1 overflow-y-auto px-4 py-6"
      >
        {/* This inner div pushes messages to the bottom */}
        <div className="flex flex-col justify-end min-h-full space-y-6">

          {/* Top sentinel — observed to trigger loading older messages */}
          <div ref={topSentinelRef} />
          {messages.length === 0 && (
            <div className="flex-1 flex items-center justify-center">
              <p className="text-base-content/40 text-sm">
                No messages yet. Say hi! 🖐🏼</p>

            </div>
          )}

          {/* Spinner shown while loading older messages */}
          {isLoadingMoreMessages && (
            <div className="flex justify-center py-2">
              <span className="loading loading-spinner loading-sm text-primary" />
              <span className="text-xs text-base-content/50 ml-2">Loading older messages…</span>
            </div>
          )}

          {/* "You've reached the beginning" label when no more messages remain */}
          {!hasMoreMessages && messages.length > 0 && (
            <p className="text-center text-xs text-base-content/40 py-2">
              ✓ Beginning of conversation
            </p>
          )}

          {messages.map((message, index) => {
            const isCurrentUser = message.senderId === authUser._id;

            // Determine if we need to show a date separator
            const currentMsgDate = formatDateSeparator(message.createdAt)
            const prevMsgDate = index > 0 ? formatDateSeparator(messages[index - 1].createdAt) : null
            const showDateSeparator = currentMsgDate !== prevMsgDate


            let profilePic = "/avatar.png"
            if (isCurrentUser) {
              profilePic = authUser.profilePic || "/avatar.png"

            } else if (selectedUser.isGroup) {
              const sendUser = useChatStore.getState().users.find(u => u._id === message.senderId)
              profilePic = sendUser?.profilePic || "/avatar.png"
            } else {
              profilePic = selectedUser.profilePic || "/avatar.png"
            }


            const reactionCounts = (message.reactions || []).reduce((acc, curr) => {
              acc[curr.emoji] = acc[curr.emoji] || { count: 0, users: [] }
              acc[curr.emoji].count += 1
              acc[curr.emoji].users.push(curr.userId)

              return acc
            }, {})




            return (
              <React.Fragment key={message._id}>
                {showDateSeparator && (
                  <div className="flex justify-center my-4">
                    <span
                      className="text-[11px] font-medium bg-base-300 text-base-content/70 px-3 py-1 rounded-full shadow-sm select-none"
                    >
                      {currentMsgDate}
                    </span>

                  </div>
                )}
                <div
                  key={message._id}
                  className={`flex ${isCurrentUser ? "justify-end" : "justify-start"}`}
                >
                  <div className="flex items-start gap-3 max-w-[80%]">
                    {!isCurrentUser && (
                      <div className="size-10 rounded-full overflow-hidden shrink-0">
                        <img src={profilePic} alt="profile-pic" className="size-full object-cover" />
                      </div>
                    )}
                    <div className={`relative group flex flex-col ${isCurrentUser ? 'items-end' : 'items-start'}`}>
                      {/* ✅ Hover bar moved inside here */}
                      {deleteMenuId === message._id && (
                        <div
                          className={`absolute -top-16 ${isCurrentUser ? "right-0" : "left-0"} z-20 bg-base-100 border border-base-300 rounded-lg shadow-lg py-1 min-w-[155px] text-xs`}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              deleteMessage(message._id, false)
                              setDeleteMenuId(null)
                            }}
                            className="w-full text-left px-3 py-1.5 hover:bg-base-200"
                          >
                            Delete for me
                          </button>
                          {isCurrentUser && (
                            <button
                              type="button"
                              onClick={() => {
                                deleteMessage(message._id, true)
                                setDeleteMenuId(null)
                              }}
                              className="w-full text-left px-3 py-1.5 text-error hover:bg-error/10"
                            >
                              Delete for everyone
                            </button>
                          )}

                        </div>
                      )}
                      <div
                        className={`absolute -top-7 ${isCurrentUser ? "right-2" : "left-2"} 
      hidden group-hover:flex items-center gap-1 bg-base-300/90 backdrop-blur-sm 
      border border-base-200 px-2 py-0.5 rounded-full shadow-md z-10 animate-fade-in`}
                      >
                        {AVAILABLE_EMOJIS.map((emoji) => (
                          <button
                            key={emoji}
                            onClick={() => reactToMessage(message._id, emoji)}
                            className="hover:scale-125 transition-transform text-sm px-0.5"
                            type="button"
                          >
                            {emoji}
                          </button>
                        ))}
                        <div className="w-px h-4 bg-base-content/20 mx-0.5" />
                        <button
                          type="button"
                          onClick={() => setDeleteMenuId(deleteMenuId === message._id ? null : message._id)}
                          title="Delete message"
                          className="hover:text-error transition-colors p-0.5"
                        >
                          <Trash2 size={14} />
                        </button>
                        {isCurrentUser && message.text && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(message._id)
                              setEditText(message.text)
                              setDeleteMenuId(null)
                            }}
                            title="Edit Message"
                            className="hover:text-primary transition-colors p-0.5"
                          >
                            <Pencil size={14} />
                          </button>
                        )}
                      </div>
                      <div
                        className={`rounded-2xl px-4 py-2.5 shadow-sm ${isCurrentUser
                          ? "bg-primary text-primary-content"
                          : "bg-base-200 text-base-content"
                          }`}
                      >
                        {message.image && (
                          <img
                            src={message.image}
                            alt="attachment"
                            className="max-w-[200px] rounded-md mb-2"
                          />
                        )}
                        {editingId === message._id ? (
                          <form
                            onSubmit={async (e) => {
                              e.preventDefault();
                              if (!editText.trim()) return;
                              await editMessage(message._id, editText.trim());
                              setEditingId(null);
                            }}
                            className="flex flex-col gap-1.5 min-w-[180px]"
                          >
                            <input
                              type="text"
                              value={editText}
                              onChange={(e) => setEditText(e.target.value)}
                              onKeyDown={(e) => e.key === "Escape" && setEditingId(null)}
                              autoFocus
                              className="input input-xs input-bordered text-base-content bg-base-100 w-full"
                            />
                            <div className="flex justify-end gap-1 text-[11px]">
                              <button type="button" onClick={() => setEditingId(null)} className="btn btn-xs btn-ghost">
                                Cancel
                              </button>
                              <button type="submit" className="btn btn-xs btn-secondary">
                                Save
                              </button>
                            </div>
                          </form>
                        ) : (
                          message.text && (
                            <p className="text-sm leading-relaxed">{highlightMatch(message.text, searchQuery)}</p>
                          )
                        )}
                        {message.linkPreview && (
                          <LinkPreviewCard
                            preview={message.linkPreview}
                          />
                        )}

                      </div>
                      <div className="flex items-center gap-1 mt-1">
                        {/* Active Reactions Pills */}
                        {Object.keys(reactionCounts).length > 0 && (
                          <div className="flex flex-wrap gap-1 mt-1 px-1">
                            {Object.entries(reactionCounts).map(([emoji, data]) => {
                              const hasReacted = data.users.includes(authUser._id);
                              return (
                                <button
                                  key={emoji}
                                  type="button"
                                  onClick={() => reactToMessage(message._id, emoji)}
                                  className={`text-xs flex items-center gap-1 px-1.5 py-0.5 rounded-full border transition-all ${hasReacted
                                    ? "bg-primary/20 border-primary text-primary-content"
                                    : "bg-base-200 border-base-300 text-base-content/80 hover:bg-base-300"
                                    }`}
                                  title={`${data.count} reaction${data.count > 1 ? "s" : ""}`}
                                >
                                  <span>{emoji}</span>
                                  <span className="font-semibold text-[10px]">{data.count}</span>
                                </button>
                              );
                            })}
                          </div>
                        )}
                        {message.isEdited && (
                          <span
                          className="text-[10px] text-base-content/50 italic"
                          >(edited)</span>
                        )}

                        <time className="text-[10px] text-base-content/60">
                          {formatMessageTime(message.createdAt)}
                        </time>
                        {/* Checkmarks only for messages sent by the logged-in user */}
                        {isCurrentUser && (
                          <span className="flex items-center">
                            {/* If recipient or any group member is online, show double tick, else single tick */}
                            {!selectedUser.isGroup && onlineUsers.includes(selectedUser._id) ? (
                              <CheckCheck size={14} className="text-sky-400" />
                            ) : selectedUser.isGroup ? (
                              <CheckCheck size={14} className="text-sky-400" />
                            ) : (
                              <Check size={14} className="text-base-content/40" />
                            )}
                          </span>
                        )}
                      </div>
                    </div>

                    {isCurrentUser && (
                      <div className="size-10 rounded-full overflow-hidden shrink-0">
                        <img src={profilePic} alt="profile-pic" className="size-full object-cover" />
                      </div>
                    )}
                  </div>
                </div>
              </React.Fragment>
            );
          })}

          {/* Bottom anchor — scrolled into view on new messages */}
          <div ref={messageEndRef} />
        </div>
      </div>

      <MessageInput />
    </div>
  );
};

export default ChatContainer;

