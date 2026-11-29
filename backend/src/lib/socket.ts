import express from "express";
import { Server, Socket } from "socket.io";
import http from "http";
import Group from "../models/group.model.js";

const app = express();
//we wrap the app and make it a server
// HTTP server for API routes

const server = http.createServer(app);

// Initializes a socket.io server on top of the HTTP server

const io = new Server(server, {
  cors: {
    // enable cors for frontend
    origin:process.env.NODE_ENV === "production" ? true : ["http://localhost:5173"],
    credentials:true
  },
});
// {userId:socketId}
const userSocketMap: Record<string, string> = {};

export function getReceiverSocketId(userId: string): string | undefined {
  return userSocketMap[userId];
}

// used to store online user
//{userId:socketId}

io.on("connection", async (socket: Socket) => {
  console.log("A user connected", socket.id);

  const userId = socket.handshake.query.userId as string;
  if(userId && userId !== "undefined"){
    userSocketMap[userId] = socket.id
  }
 

  try {
    // Find all groups this user is a member of 
    const userGroups = await Group.find({ members: userId })
    userGroups.forEach(group => {
      socket.join(group._id!.toString())
    })
  } catch (error) {
    console.error("Socket group join error:", error);
  }
  //   io.emit is used to send an event to all connected clients
  io.emit("getOnlineUsers", Object.keys(userSocketMap));

  socket.on("joinGroup",(groupId:string)=>{
    if(groupId) socket.join(groupId)
  })

  socket.on("startWatchParty", ({ groupId, videoUrl }:{groupId:string;videoUrl:string}) => {
    // Broadcast the video URL to everyone else in the group
    socket.to(groupId).emit("watchPartyStarted", { videoUrl, groupId })
  })

  // Someone hits the play,pause, or scrubs to a new time 
  socket.on("syncVideo", ({ groupId, action, time }:{groupId:string;action:string;time:number}) => {
    // action will be "play","pause","seek"
    socket.to(groupId).emit("videoSynced", { action, time })
  })

  // Some one ends the watch party
  socket.on("endWatchParty", ({ groupId }:{groupId:string}) => {
    socket.to(groupId).emit("watchPartyEnded")
  })

  // Listen for 'typing ' event from the client
  socket.on('typing', ({ senderId, receiverId }:{senderId:string;receiverId:string}) => {
    const receiverSocketId = getReceiverSocketId(receiverId)
    if (receiverSocketId) {
      // Forward the 'typing' event only to the specific  receiver 
      io.to(receiverSocketId).emit('userTyping', { senderId })
    }
  })
  // Listen to 'stopTyping' event from the client 
  socket.on('stopTyping', ({ senderId, receiverId }:{senderId:string;receiverId:string}) => {
    const receiverSocketId = getReceiverSocketId(receiverId)

    if (receiverSocketId) {
      io.to(receiverSocketId).emit('userStoppedTyping', { senderId })
    }
  })
  // Listening for "ViewingChat" -= user opened someone's chat
  socket.on("viewingChat", ({ viewerId, chatId, isGroup }: { viewerId: string; chatId: string; isGroup: boolean }) => {
    if (isGroup) {
      // Tell everyone in the group that this user is viweing 
      socket.to(chatId).emit('userViewingChat', { viewerId })
    } else {
      // Tell the specific dm partner
      const receiverSocketId = getReceiverSocketId(chatId)
      if (receiverSocketId) {
        io.to(receiverSocketId).emit("userViewingChat", { viewerId })
      }
    }
  })

  // Listen for "leftCHat" - user closed or switched away
  socket.on("leftChat", ({ viewerId, chatId, isGroup }: { viewerId: string; chatId: string; isGroup: boolean }) => {
    if (isGroup) {
      socket.to(chatId).emit("userLeftChat", { viewerId })
    } else {
      const receiverSocketId = getReceiverSocketId(chatId)
      if (receiverSocketId) {
        io.to(receiverSocketId).emit("userLeftChat", { viewerId })
      }
    }

  })


  socket.on("disconnect", () => {
    console.log("A user disconnected", socket.id);
    if(userId && userSocketMap[userId] === socket.id){
      delete userSocketMap[userId];
    }
    io.emit("getOnlineUsers", Object.keys(userSocketMap));
  });
});

export { io, app, server };
