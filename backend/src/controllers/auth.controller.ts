import { Request, Response } from "express";
import cloudinary from "../lib/cloudinary.js";
import { generateToken } from "../lib/utils.js";
import User from "../models/user.model.js";
import bcrypt from "bcryptjs";

// Signup
export const signup = async (req: Request, res: Response): Promise<void> => {
  const { fullName, email, password, profilePic } = req.body;

  try {
    // hash passwords
    // dcryptjs is used to hash password
    if (!fullName || !email || !password) {
      res.status(400).json({ message: "All Fields are required" });
      return
    }
    if (password.length < 6) {
      res
        .status(400)
        .json({ message: "Password must be at least 6 characters" });
      return
    }
    // if user already exists
    const existinguser = await User.findOne({ email });
    if (existinguser){
       res.status(400).json({ message: "Email already exists" });
return
    } 

    // Hash the password
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    // create a new user
    const newUser = new User({
      fullName,
      email,
      password: hashedPassword,
    });

    if (newUser) {
      // generate jwt token here
      generateToken(newUser._id!.toString(), res);
      // save user in the database
      await newUser.save();

      // send the response
      res.status(201).json({
        _id: newUser._id,
        fullName: newUser.fullName,
        email: newUser.email,
        profilePic: newUser.profilePic,
      });
    } else {
      res.status(400).json({ message: "Invalid user data" });
    }
  } catch (error:unknown) {
const message = error instanceof Error ? error.message : "Unknown error"
    console.log("Error in signup controller", message);
    res.status(500).json({ message: "Internal server error" });
  }
};

// Login
export const login = async (req:Request, res:Response):Promise<void> => {
  const { email, password } = req.body;

  try {
    const user = await User.findOne({ email });
    if (!user) {
     res.status(400).json({ message: "Invalid Credentials" });
    return
    }
    const isPasswordCorrect = await bcrypt.compare(password, user.password);
    if (!isPasswordCorrect) {
     res.status(400).json({ message: "Invalid Credentials" });
    return
    }
    generateToken(user._id!.toString(), res);

    res.status(200).json({
      _id: user._id,
      fullName: user.fullName,
      email: user.email,
      profilePic: user.profilePic,
    });
  } catch (error:unknown) {
    const message = error instanceof Error ? error.message : "Unkown error"
    console.log("Error in login controller",message);
    res.status(500).json({ message: "Internal server error" });
  }
};

// Logout
export const logout = (req:Request, res:Response):void => {
  // clearing the cookie
  try {
    res.cookie("jwt", "", { maxAge: 0 });
    res.status(200).json({ message: "Logged out successfully" });
  } catch (error:unknown) {
    const message = error instanceof Error ? error.message: "Unknown error"
    console.log("Error in logout controller", message);
    res.status(500).json({ message: "Internal server error" });
  }
};

// only update the profile pic
export const updateProfile = async (req:Request, res:Response):Promise<void> => {
  try {
    const { profilePic } = req.body;
    const userId = req.user!._id;
    if (!profilePic) {
       res.status(400).json({ message: "Profile pic is required" });
    return
      }

    const uploadResponse = await cloudinary.uploader.upload(profilePic);

    const updatedUser = await User.findByIdAndUpdate(
      userId,
      {
        profilePic: uploadResponse.secure_url,
      },
      { new: true }
    );

    res.status(200).json(updatedUser);
  } catch (error:unknown) {
    const message = error instanceof Error ? error.message : "Unkown error"
    console.log("error in update profile", message);
    res.status(500).json({ message: "Internal server error" });
  }
};

export const checkAuth = (req:Request, res:Response):void => {
  try {
    res.status(200).json(req.user);
  } catch (error:unknown) {
const message = error instanceof Error ? error.message : "Unkown error"
    console.log("error in checkAuth controller", message);
    res.status(500).json({ message: "Internal server error" });
  }
};
