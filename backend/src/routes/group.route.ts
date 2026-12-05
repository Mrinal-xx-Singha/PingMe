import express from "express"
import { protectRoute } from "../middleware/auth.middleware.js"
import { addMembersToGroup, createGroup, deleteGroup, getGroups, removeMemberFromGroup } from "../controllers/group.controller.js"

const router = express.Router()


router.post("/", protectRoute, createGroup)
router.get("/", protectRoute, getGroups)
router.post("/:groupId/members", protectRoute, addMembersToGroup)
router.delete("/:groupId/members/:memberId", protectRoute, removeMemberFromGroup)
router.delete("/:groupId",protectRoute,deleteGroup)

export default router