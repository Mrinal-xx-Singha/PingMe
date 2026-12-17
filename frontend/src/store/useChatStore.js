import { create } from "zustand";
import toast from "react-hot-toast";
import { axiosInstance } from "../lib/axios";
import { useAuthStore } from "./useAuthStore";
import { playSendSound, playReceiveSound } from "../lib/sounds";

export const useChatStore = create((set, get) => ({
  messages: [],
  users: [],
  selectedUser: null,
  isUsersLoading: false,
  isMessagesLoading: false,
  typingUsers: [],
  groups: [],
  isGroupLoading: false,
  // --- Pagination state ---
  hasMoreMessages: false,
  isLoadingMoreMessages: false,
  oldestMessageId: null, // cursor: _id of the oldest message currently loaded

  // -- Watch party states ---
  activeVideoUrl: null,
  watchPartyGroupId: null,
  videoAction: null,
  videoTime: 0,
  viewingUsers: [], // array of userIds who are currently viewing this chat
  isSoundEnabled: localStorage.getItem("pingme-sound") !== "false",
  searchQuery: "",
  setSearchQuery: (query) => set({ searchQuery: query }),
  unreadCounts: {},
  toggleSound: () => {
    const nextState = !get().isSoundEnabled;
    localStorage.setItem("pingme-sound", nextState)
    set({ isSoundEnabled: nextState })
  },



  subscribeToTyping: () => {
    const socket = useAuthStore.getState().socket;
    if (!socket) return
    socket.on('userTyping', ({ senderId }) => {
      set((state) => ({
        typingUsers: [...new Set([...state.typingUsers, senderId])]
      }))

    })

    socket.on("userStoppedTyping", ({ senderId }) => {
      // Remove user from typing list 
      set((state) => ({
        typingUsers: state.typingUsers.filter((id) => id !== senderId)
      }))
    })
  },
  unsubscribeFromTyping: () => {
    const socket = useAuthStore.getState().socket;
    if (!socket) return
    socket.off("userTyping")
    socket.off("userStoppedTyping")
  },
  subscribeToPresence: () => {
    const socket = useAuthStore.getState().socket
    if (!socket) return

    socket.on('userViewingChat', ({ viewerId }) => {
      set((state) => ({
        viewingUsers: [...new Set([...state.viewingUsers, viewerId])]
      }))
    })

    socket.on("userLeftChat", ({ viewerId }) => {
      set((state) => ({
        viewingUsers: state.viewingUsers.filter((id) => id !== viewerId)
      }))
    })
  },
  unsubscribeFromPresence: () => {
    const socket = useAuthStore.getState().socket
    if (!socket) return
    socket.off("userViewingChat")
    socket.off("userLeftChat")
  },
  // Emit when you open a chat
  emitViewingChat: (chatId, isGroup) => {
    const socket = useAuthStore.getState().socket
    const authUser = useAuthStore.getState().authUser._id
    if (!socket || !authUser) return
    if (isGroup) socket.emit("joinGroup", chatId)
    socket.emit("viewingChat", { viewerId: authUser._id, chatId, isGroup: !!isGroup })
  },
  // Emit when you leave a chat
  emitLeftChat: (chatId, isGroup) => {
    const socket = useAuthStore.getState().socket
    if (!socket) return
    const viewerId = useAuthStore.getState().authUser._id
    socket.emit("leftChat", { viewerId, chatId, isGroup: !!isGroup })
  },

  subscribeToWatchParty: () => {
    const socket = useAuthStore.getState().socket
    if (!socket) return

    socket.on("watchPartyStarted", ({ videoUrl, groupId }) => {
      set({ activeVideoUrl: videoUrl, watchPartyGroupId: groupId, videoAction: 'play', videoTime: 0 })
      toast.success("A Watch Party has started 🍿")
    })

    socket.on("videoSynced", ({ action, time }) => {
      set({ videoAction: action, videoTime: time })
    })

    socket.on("watchPartyEnded", () => {
      set({ activeVideoUrl: null, watchPartyGroupId: null })
      toast.error("Watch Party ended.")
    })
    socket.on("groupDeleted", ({ groupId }) => {
      set((state) => ({
        groups: state.groups.filter((g) => g._id !== groupId),
        selectedUser: state.selectedUser?._id === groupId ? null : state.selectedUser
      }))
      toast.error("This group was deleted by the admin.")
    })
  },
  unsubscribeFromWatchParty: () => {
    const socket = useAuthStore.getState().socket
    if (!socket) return
    socket.off("watchPartyStarted")
    socket.off("videoSynced")
    socket.off("watchPartyEnded")
    socket.off("groupDeleted")
  },
  handleUnreadMessage: (newMsg) => {
    const { selectedUser, unreadCounts } = get()
    const myId = useAuthStore.getState().authUser?._id
    if (newMsg.senderId === myId) return

    const chatId = newMsg.groupId || newMsg.senderId;
    if (selectedUser?._id === chatId) return

    set({
      unreadCounts: {
        ...unreadCounts,
        [chatId]: (unreadCounts[chatId] || 0) + 1,
      }
    })
  },
  subscribeToUnread: () => {
    const socket = useAuthStore.getState().socket
    if (!socket) return
    socket.on("newMessage", get().handleUnreadMessage)
  },
  unsubscribeFromUnread: () => {
    const socket = useAuthStore.getState().socket;
    if (!socket) return
    socket.off("newMessage", get().handleUnreadMessage)
  },

  // Call these when the CURRENT user clicks a button
  startWatchParty: (groupId, videoUrl) => {
    const socket = useAuthStore.getState().socket
    if (!socket) return
    set({ activeVideoUrl: videoUrl, watchPartyGroupId: groupId, videoAction: "play", videoTime: 0 })
    socket.emit("startWatchParty", { groupId, videoUrl })

  },
  syncVideo: (groupId, action, time) => {
    const socket = useAuthStore.getState().socket
    if (!socket) return
    set({ videoAction: action, videoTime: time })
    socket.emit("syncVideo", { groupId, action, time })
  },
  endWatchParty: (groupId) => {
    const socket = useAuthStore.getState().socket
    if (!socket) return
    set({ activeVideoUrl: null, watchPartyGroupId: null })
    socket.emit("endWatchParty", { groupId })
  },

  getUsers: async () => {
    set({ isUsersLoading: true });
    try {
      const res = await axiosInstance.get("/message/users");
      set({ users: res.data });
    } catch (error) {
      console.log("Error getUsers", error);
      toast.error(error.response?.data?.message || "Failed to fetch users");
    } finally {
      set({ isUsersLoading: false });
    }
  },
  getGroups: async () => {
    set({ isGroupLoading: true })
    try {
      const res = await axiosInstance.get("/groups")
      set({ groups: res.data })
    } catch (error) {
      toast.error(error.response?.data?.message || "Failed to fetch groups")

    } finally {
      set({ isGroupLoading: false })
    }

  },
  createGroup: async (groupData) => {
    try {
      const res = await axiosInstance.post("/groups", groupData)
      set({ groups: [...get().groups, res.data] })
      toast.success("Group created successfull!")
    } catch (error) {
      toast.error(error.response?.data?.message || "Failed to create group")
    }

  },
  removeMember: async (groupId, memberId) => {
    try {
      await axiosInstance.delete(`/groups/${groupId}/members/${memberId}`)

      // Update the currently selected group so the UI updates instantly
      const currentSelected = get().selectedUser;
      if (currentSelected && currentSelected._id === groupId) {
        // Filter out the member (handle both populated objects and raw ID string)
        const updatedMembers = currentSelected.members.filter(m => (typeof m === "object" ? m._id !== memberId : m !== memberId))
        set({ selectedUser: { ...currentSelected, members: updatedMembers } })
      }
      toast.success("Member removed")
      get().getGroups() //Refreshes the sidebar data quietly in the background 
    } catch (error) {
      toast.error(error.response?.data?.error || "Failed to remove member")
    }
  },
  deleteGroup: async (groupId) => {
    try {
      await axiosInstance.delete(`/groups/${groupId}`)
      set((state) => ({
        groups: state.groups.filter((g) => g._id !== groupId),
        selectedUser: state.selectedUser?._id === groupId ? null : state.selectedUser
      }))
      toast.success("Group deleted")
    } catch (error) {
      toast.error(error.response?.data?.error || "Failed to delete group")
    }

  },

  // Initial load — resets pagination state for the selected user
  getMessages: async (userId) => {
    set({ isMessagesLoading: true, messages: [], hasMoreMessages: false, oldestMessageId: null });
    try {
      const endPoint = get().selectedUser?.isGroup
        ? `/message/group/${userId}?limit=20` :
        `/message/${userId}?limit=20`
      const res = await axiosInstance.get(endPoint);
      const { messages, hasMore } = res.data;
      set({
        messages,
        hasMoreMessages: hasMore,
        oldestMessageId: messages.length > 0 ? messages[0]._id : null,
      });
    } catch (error) {
      toast.error(error.response?.data?.message || "Failed to fetch messages");
    } finally {
      set({ isMessagesLoading: false });
    }
  },

  // Load older messages using the cursor — prepends to the existing list
  loadMoreMessages: async (userId) => {
    const { isLoadingMoreMessages, hasMoreMessages, oldestMessageId, messages } = get();
    if (isLoadingMoreMessages || !hasMoreMessages || !oldestMessageId) return;

    set({ isLoadingMoreMessages: true });
    try {
      const endPoint = get().selectedUser?.isGroup ? `/message/group/${userId}?limit=20&before=${oldestMessageId}` : `/message/${userId}?limit=20&before=${oldestMessageId}`
      const res = await axiosInstance.get(endPoint);

      const { messages: olderMessages, hasMore } = res.data;
      set({
        messages: [...olderMessages, ...messages], // prepend older messages
        hasMoreMessages: hasMore,
        oldestMessageId: olderMessages.length > 0 ? olderMessages[0]._id : oldestMessageId,
      });
    } catch (error) {
      toast.error(error.response?.data?.message || "Failed to load more messages");
    } finally {
      set({ isLoadingMoreMessages: false });
    }
  },

  sendMessage: async (messageData) => {
    const { selectedUser, messages } = get();
    try {
      const endPoint = selectedUser.isGroup ? `/message/group/send/${selectedUser._id}` : `/message/send/${selectedUser._id}`
      const res = await axiosInstance.post(endPoint, messageData);

      set({ messages: [...messages, res.data] });
      if (get().isSoundEnabled) {
        playSendSound()
      }
    } catch (error) {
      toast.error(error.response?.data?.message || "Failed to send message");
    }
  },

  reactToMessage: async (messageId, emoji) => {
    try {
      const res = await axiosInstance.put(`/message/${messageId}/react`, { emoji })
      // Optimistically update the message reactions in state
      set((state) => ({
        messages: state.messages.map((msg) => msg._id === messageId ? { ...msg, reactions: res.data } : msg)
      }))
    } catch (error) {
      toast.error(error.response?.data?.error || "Failed to react");
    }

  },
  deleteMessage: async (messageId, deleteForEveryone = false) => {
    try {
      const type = deleteForEveryone ? "everyone" : "me"
      await axiosInstance.delete(`/message/${messageId}?type=${type}`)
      set((state) => ({
        messages: state.messages.filter((msg) => msg._id !== messageId)
      }))
      toast.success(deleteForEveryone ? "Deleted for everyone" : "Deleted for you")
    } catch (error) {
      toast.error(error.response?.data?.error || "Failed to delete message")

    }
  },
  editMessage: async (messageId, text) => {
    try {
      const res = await axiosInstance.put(`/message/${messageId}`, { text })
      set((state) => ({
        messages: state.messages.map((msg) => msg._id === messageId ? { ...msg, text: res.data.text, isEdited: true } : msg)
      }))

      toast.success("Message updated")

    } catch (error) {
      toast.error(error.response?.data?.error || "Failed to edit message")
    }
  },
  handleNewMessage: (newMsg) => {
    const { selectedUser } = get()
    if (!selectedUser) return
    if (selectedUser.isGroup) {
      if (newMsg.groupId !== selectedUser._id) return
      if (newMsg.senderId === useAuthStore.getState().authUser._id) return

    } else {
      if (newMsg.senderId !== selectedUser._id) return
    }
    set({ messages: [...get().messages, newMsg] })
    if (get().isSoundEnabled) playReceiveSound();
  },

  subscribeToMessages: () => {
    const { selectedUser } = get();
    const socket = useAuthStore.getState().socket
    if (!selectedUser || !socket) return


    socket.on("newMessage", get().handleNewMessage);

    socket.on("messageEdited", ({ messageId, text, isEdited }) => {
      set((state) => ({
        messages: state.messages.map((msg) => msg._id === messageId ? { ...msg, text, isEdited } : msg)
      }))
    })

    socket.on("messageDeleted", ({ messageId }) => {
      set((state) => ({
        messages: state.messages.filter((msg) => msg._id !== messageId)
      }))
    })

    socket.on("linkPreviewReady", ({ messageId, linkPreview }) => {
      set((state) => ({
        messages: state.messages.map((msg) => msg._id === messageId ? { ...msg, linkPreview } : msg)
      }))

    })

    socket.on("messageReactionUpdated", ({ messageId, reactions }) => {
      set((state) => ({
        messages: state.messages.map((msg) => msg._id === messageId ? { ...msg, reactions } : msg)
      }))
    })
  },

  unsubscribeFromMessages: () => {
    const socket = useAuthStore.getState().socket;
    if (!socket) return
    socket.off("linkPreviewReady")
    socket.off("messageReactionUpdated")
    socket.off("messageEdited")
    socket.off("messageDeleted")
    socket.off("newMessage", get().handleNewMessage)
  },

  setSelected: (selectedUser) =>
    set((state) => ({
      selectedUser,
      searchQuery: "",
      unreadCounts: selectedUser
        ? { ...state.unreadCounts, [selectedUser._id]: 0 }
        : state.unreadCounts,
    })),

}));