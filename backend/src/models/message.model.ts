import mongoose,{Document,Schema,Types} from "mongoose";


export interface IReaction{
  userId:Types.ObjectId;
  emoji:string;
}

export interface ILinkPreview{
  url:string;
  title?:string;
  description?:string;
  image?:string;
}

export interface IMessage extends Document {
  senderId:Types.ObjectId;
  receiverId?:Types.ObjectId;
  groupId?:Types.ObjectId;
  text?:string;
  image?:string;
  linkPreview?:ILinkPreview;
  reactions:IReaction[];
  deletedFor:Types.ObjectId[];
  createdAt:Date;
  updatedAt:Date;
  isEdited?:boolean;
}


const messageSchema = new Schema<IMessage>(
  {
    senderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    receiverId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
    },
    groupId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Group"
    },
    text: {
      type: String,
    },
    isEdited:{
      type:Boolean,
      default:false,
    },
    image: {
      type: String,
    },
    linkPreview: {
      url: String,
      title: String,
      description: String,
      image: String

    },
    reactions: [
      {
        userId: {
          type: mongoose.Schema.Types.ObjectId,
          ref: "User",
          required: true
        },
        emoji: {
          type: String,
          required: true
        }
      }
    ],
    deletedFor:[
      {
        type:mongoose.Schema.Types.ObjectId,
        ref:"User"
      }
    ]
  },
  { timestamps: true }
);
const Message = mongoose.model<IMessage>("Message", messageSchema);

export default Message;
