import mongoose,{Document,Schema,Types} from "mongoose"


export interface IGroup extends Document{
    name:string;
    adminId:Types.ObjectId;
    members:Types.ObjectId[];
    groupPic:string;
    createdAt:Date;
    updatedAt:Date;
}

const groupSchema = new Schema<IGroup>({
    name: {
        type: String,
        required: true,
        trim: true,
    },
    adminId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true
    },
    members: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
        }
    ],
    groupPic: {
        type: String,
        default: ""
    }


}, {
    timestamps: true
})


const Group = mongoose.model<IGroup>("Group", groupSchema)
export default Group