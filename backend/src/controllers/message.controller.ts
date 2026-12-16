import { Request, Response } from "express";
import cloudinary from "../lib/cloudinary.js";
import { getReceiverSocketId, io } from "../lib/socket.js";
import Message from "../models/message.model.js";
import User from "../models/user.model.js";
import { extractUrl, fetchLinkPreview } from "../lib/linkPreview.js";
import { Types } from "mongoose";
import Group from "../models/group.model.js";

export const getUsersForSidebar = async (req: Request, res: Response): Promise<void> => {
  try {
    const loggedInUserId = req.user?._id;
    if (!loggedInUserId) {
      res.status(400).json({ error: "Invalid user authentication" });
      return;
    }
    const filteredUsers = await User.find({ _id: { $ne: loggedInUserId } }).select("-password -__v");
    res.status(200).json(filteredUsers);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Unknown error";
    console.error("Error in getUsersForSidebar:", message);
    res.status(500).json({ error: "Internal server error" });
  }
};

export const getMessages = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id: userToChatId } = req.params;
    const myId = req.user?._id;

    if (!myId || !userToChatId) {
      res.status(400).json({ error: "Invalid user IDs" });
      return;
    }

    const limit = parseInt(req.query.limit as string) || 20;
    const before = req.query.before as string | undefined;

    const baseQuery: Record<string, unknown> = {
      $or: [
        { senderId: myId, receiverId: userToChatId },
        { senderId: userToChatId, receiverId: myId },
      ],
      deletedFor: { $ne: myId }
    };

    if (before) baseQuery._id = { $lt: before };

    const messages = await Message.find(baseQuery).sort({ _id: -1 }).limit(limit + 1).lean();
    const hasMore = messages.length > limit;
    const payload = messages.slice(0, limit).reverse();

    res.status(200).json({ messages: payload, hasMore });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Unknown error";
    console.error("Error in getMessages controller:", message);
    res.status(500).json({ error: "Internal server error" });
  }
};

export const sendMessage = async (req: Request, res: Response): Promise<void> => {
  try {
    const { text, image } = req.body;
    const receiverId = req.params.id as string;
    const senderId = req.user?._id;

    if (!senderId || !receiverId) {
      res.status(400).json({ error: "Invalid user IDs" });
      return;
    }
    if (!text?.trim() && !image) {
      res.status(400).json({ error: "Message text or image is required" });
      return;
    }

    let imageUrl: string | null = null;
    if (image) {
      try {
        const uploadResponse = await cloudinary.uploader.upload(image, { folder: "messages" });
        imageUrl = uploadResponse.secure_url;
      } catch (cloudError: unknown) {
        const msg = cloudError instanceof Error ? cloudError.message : "Unknown error";
        console.error("Cloudinary upload failed:", msg);
        res.status(500).json({ error: "Image upload failed" });
        return;
      }
    }

    const newMessage = new Message({
      senderId,
      receiverId,
      text: text?.trim(),
      image: imageUrl,
    });
    await newMessage.save();

    if (text) {
      const url = extractUrl(text);
      if (url) {
        fetchLinkPreview(url).then(async (preview) => {
          if (preview) {
            newMessage.linkPreview = preview;
            await newMessage.save();
            const receiverSocketId = getReceiverSocketId(receiverId);
            if (receiverSocketId) io.to(receiverSocketId).emit("linkPreviewReady", { messageId: newMessage._id, linkPreview: preview });
            const senderSocketId = getReceiverSocketId(senderId.toString());
            if (senderSocketId) io.to(senderSocketId).emit("linkPreviewReady", { messageId: newMessage._id, linkPreview: preview });
          }
        });
      }
    }

    const receiverSocketId = getReceiverSocketId(receiverId);
    if (receiverSocketId) io.to(receiverSocketId).emit("newMessage", newMessage);

    res.status(201).json(newMessage);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Unknown error";
    console.error("Error in sendMessage controller:", message);
    res.status(500).json({ error: "Internal server error" });
  }
};

export const getGroupMessages = async (req: Request, res: Response): Promise<void> => {
  try {
    const { groupId } = req.params;
    const userId = req.user!._id
    const group = await Group.findById(groupId)

    if (!group || !group.members.some((m) => m.toString() === userId.toString())) {

      res.status(403).json({ error: "Access denied" })
      return
    }
    const limit = parseInt(req.query.limit as string) || 20;
    const before = req.query.before as string | undefined;

    const baseQuery: Record<string, unknown> = { groupId, deletedFor: { $ne: userId }, };
    if (before) baseQuery._id = { $lt: before };

    const messages = await Message.find(baseQuery).sort({ _id: -1 }).limit(limit + 1).lean();
    const hasMore = messages.length > limit;
    const payload = messages.slice(0, limit).reverse();

    res.status(200).json({ messages: payload, hasMore });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Unknown error";
    console.error("Error in getGroupMessages:", message);
    res.status(500).json({ error: "Internal server error" });
  }
};

export const sendGroupMessage = async (req: Request, res: Response): Promise<void> => {
  try {
    const { text, image } = req.body;
    const { groupId } = req.params;

    const group = await Group.findById(groupId)
    const senderId = req.user!._id;

    if (!group || !group.members.some((m) => m.toString() === senderId.toString())) {
      res.status(403).json({ error: "Access denied" })
      return
    }

    if (!text?.trim() && !image) {
      res.status(400).json({ error: "Message text or image is required" });
      return;
    }

    let imageUrl: string | null = null;
    if (image) {
      const uploadResponse = await cloudinary.uploader.upload(image, { folder: "messages" });
      imageUrl = uploadResponse.secure_url;
    }

    const newMessage = new Message({ senderId, groupId, text: text?.trim(), image: imageUrl });
    await newMessage.save();

    io.to(groupId).emit("newMessage", newMessage);

    if (text) {
      const url = extractUrl(text);
      if (url) {
        fetchLinkPreview(url).then(async (preview) => {
          if (preview) {
            newMessage.linkPreview = preview;
            await newMessage.save();
            io.to(groupId).emit("linkPreviewReady", { messageId: newMessage._id, linkPreview: preview });
          }
        });
      }
    }

    res.status(201).json(newMessage);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Unknown error";
    console.error("Error in sendGroupMessage:", message);
    res.status(500).json({ error: "Internal server error" });
  }
};

export const toggleReaction = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id: messageId } = req.params;
    const { emoji } = req.body;
    const userId = req.user!._id as Types.ObjectId;

    if (!emoji) {
      res.status(400).json({ error: "Emoji is required" });
      return;
    }

    const message = await Message.findById(messageId);
    if (!message) {
      res.status(404).json({ error: "Message not found" });
      return;
    }

    if (!message.reactions) message.reactions = [];

    const existingIndex = message.reactions.findIndex(
      (r) => r.userId.toString() === userId.toString() && r.emoji === emoji
    );

    if (existingIndex > -1) {
      message.reactions.splice(existingIndex, 1);
    } else {
      message.reactions = message.reactions.filter(
        (r) => r.userId.toString() !== userId.toString()
      );
      message.reactions.push({ userId, emoji });
    }

    await message.save();

    const reactionPayload = { messageId: message._id, reactions: message.reactions };

    if (message.groupId) {
      io.to(message.groupId.toString()).emit("messageReactionUpdated", reactionPayload);
    } else {
      const receiverSocketId = getReceiverSocketId(message.receiverId!.toString());
      const senderSocketId = getReceiverSocketId(message.senderId.toString());
      if (receiverSocketId) io.to(receiverSocketId).emit("messageReactionUpdated", reactionPayload);
      if (senderSocketId) io.to(senderSocketId).emit("messageReactionUpdated", reactionPayload);
    }

    res.status(200).json(message.reactions);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Unknown error";
    console.error("Error in toggleReaction controller:", message);
    res.status(500).json({ error: "Internal server error" });
  }
};

export const deleteMessage = async (req: Request, res: Response) => {
  try {
    const { id: messageId } = req.params
    const type = req.query.type as string; // "me" | "everyone"
    const userId = req.user!._id

    const message = await Message.findById(messageId)
    if (!message) {
      res.status(404).json({ error: "Message not found" })
      return
    }
    if (type === "everyone") {
      // Only the sender can delete for everyone
      if (message.senderId.toString() !== userId.toString()) {
        res.status(403).json({ error: "Only the sender can delete for everyone" })
        return
      }

      await Message.findByIdAndDelete(messageId)
      if (message.groupId) {
        io.to(message.groupId.toString()).emit("messageDeleted", { messageId })

      } else {
        const receiverSocketId = getReceiverSocketId(message.receiverId!.toString())
        const senderSocketId = getReceiverSocketId(message.senderId.toString())
        if (receiverSocketId) io.to(receiverSocketId).emit("messageDeleted", { messageId })
        if (senderSocketId) io.to(senderSocketId).emit("messageDeleted", { messageId })
      }
      res.status(200).json({ message: 'Message deleted for everyone' })
      return
    }

    // Default: "Delete for me"
    await Message.findByIdAndUpdate(messageId, {
      $addToSet: { deletedFor: userId }
    })

    res.status(200).json({ message: 'Message deleted for you' })
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Unknown error";

    console.error("Error in deleteMessage controller:", message)
    res.status(500).json({ error: "Internal server error" })
  }
}

export const editMessage = async (req: Request, res: Response): Promise<void> => {
  try {
    const { id: messageId } = req.params;
    const { text } = req.body
    const userId = req.user!._id
    if (!text?.trim) {
      res.status(400).json({ error: "Message text cannot be empty" })
      return
    }
    const message = await Message.findById(messageId)
    if (!message) {
      res.status(404).json({ error: "Message not found" })
      return
    }

    // Only the sender can edit their message 
    if (message.senderId.toString() !== userId.toString()) {
      res.status(403).json({ error: "Only the sender can edit this message" })
      return
    }

    message.text = text.trim()
    message.isEdited = true
    await message.save()

    const editPayload = {
      messageId: message._id,
      text: message.text,
      isEdited: true
    }

    if (message.groupId) {
      io.to(message.groupId.toString()).emit("messageEdited", editPayload)

    } else {
      const receiverSocketId = getReceiverSocketId(message.receiverId!.toString());
      const senderSocketId = getReceiverSocketId(message.senderId.toString());
      if (receiverSocketId) io.to(receiverSocketId).emit("messageEdited", editPayload);
      if (senderSocketId) io.to(senderSocketId).emit("messageEdited", editPayload);

    }
    res.status(200).json(message)
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Unknown error"
    console.error("Error in editMessage controller:", message)
    res.status(500).json({ error: "Internal server error" })

  }
}