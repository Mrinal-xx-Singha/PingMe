import { Request, Response } from "express";
import Group from "../models/group.model.js";
import { Types } from "mongoose";
import Message from "../models/message.model.js"
import { io } from "../lib/socket.js";

export const createGroup = async (req: Request, res: Response): Promise<void> => {
  try {
    const { name, members } = req.body;
    const adminId = req.user!._id;

    const allMembers = [...new Set([...members, adminId.toString()])];
    const group = new Group({ name, adminId, members: allMembers });
    await group.save();
    await group.populate("members","-password")

    res.status(201).json(group);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Unknown error";
    console.error("Error creating group:", message);
    res.status(500).json({ error: "Internal server error" });
  }
};

export const getGroups = async (req: Request, res: Response): Promise<void> => {
  try {
    const userId = req.user!._id;
    const groups = await Group.find({ members: userId }).populate("members", "-password");
    res.status(200).json(groups);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Unknown error";
    console.error("Error fetching groups:", message);
    res.status(500).json({ error: "Internal server error" });
  }
};

export const addMembersToGroup = async (req: Request, res: Response): Promise<void> => {
  try {
    const { groupId } = req.params;
    const { newMemberId } = req.body;
    const adminId = req.user!._id;

    const group = await Group.findById(groupId);
    if (!group) { res.status(404).json({ error: "Group not found" }); return; }

    if (group.adminId.toString() !== adminId.toString()) {
      res.status(403).json({ error: "Only the group admin can add members" });
      return;
    }

    const alreadyMember = group.members.some((m: Types.ObjectId) => m.toString() === newMemberId);
    if (alreadyMember) {
      res.status(400).json({ error: "User is already in the group" });
      return;
    }

    group.members.push(new Types.ObjectId(newMemberId));
    await group.save();
    res.status(200).json(group);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Unknown error";
    console.error("Error adding member:", message);
    res.status(500).json({ error: "Internal server error" });
  }
};

export const removeMemberFromGroup = async (req: Request, res: Response): Promise<void> => {
  try {
    const { groupId, memberId } = req.params;
    const currentUserId = req.user!._id;

    const group = await Group.findById(groupId);
    if (!group) { res.status(404).json({ error: "Group not found" }); return; }

    const isAdmin = group.adminId.toString() === currentUserId.toString();
    const isSelf = currentUserId.toString() === memberId;

    if (!isAdmin && !isSelf) {
      res.status(403).json({ error: "You don't have permission to remove this member" });
      return;
    }
    if (memberId === group.adminId.toString()) {
      res.status(400).json({ error: "The admin cannot leave the group. You must delete the group instead" });
      return;
    }

    group.members = group.members.filter((id: Types.ObjectId) => id.toString() !== memberId);
    await group.save();
    res.status(200).json(group);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Unknown error";
    console.error("Error removing member:", message);
    res.status(500).json({ error: "Internal server error" });
  }
};

export const deleteGroup = async(req:Request,res:Response):Promise<void>=>{
  try {
    const {groupId} = req.params
    const userId = req.user!._id

    const group = await Group.findById(groupId)
    if(!group){
      res.status(404).json({error:"Group not found"})
      return
    }
    // Only the creator (adminId) cam delete the group
    if(group.adminId.toString() !== userId.toString()){
      res.status(403).json({error:"Only the group admin can delete this group"})
      return
    }
    // Delete all messages belonging to this group, then delete the group
    await Message.deleteMany({groupId})
    await Group.findByIdAndDelete(groupId)

    io.to(groupId).emit("groupDeleted",{groupId})

    res.status(200).json({message:"Group deleted successfully"})

  } catch (error:unknown) {
    const message = error instanceof Error ? error.message : "Unknown error";
    console.error("Error deleting group:",message)

    res.status(500).json({error:"Internal server error"});
  }
}