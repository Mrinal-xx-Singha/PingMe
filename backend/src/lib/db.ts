import mongoose from "mongoose";

export const connectDB = async ():Promise<void> => {
  try {
    const connection = await mongoose.connect(process.env.MONGO_URI as string);
    console.log(`Mongo DB Connected ${connection.connection.host}`);
  } catch (error) {
    console.log("Mongodb connection error",error);
  }
};
