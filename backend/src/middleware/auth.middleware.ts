import jwt, { JwtPayload } from "jsonwebtoken";
import User from "../models/user.model.js";
import { Request,Response,NextFunction } from "express";


interface DecodedToken extends JwtPayload{
  userId:string;
}
/**
 * Checks for a jwt token in cookies
 * verifies it 
 * retrieves the user from the database
 * Attaches the user to the req object if valid
 * 
 * 
 */

export const protectRoute = async (req:Request, res:Response, next:NextFunction):Promise<void> => {
  try {
    // grap the cookie
    const token:string | undefined = req.cookies.jwt;

    if (!token) {
     res
        .status(401)
        .json({ message: "Unauthorized - No Token Provided" });
    return
      }

    const decoded = jwt.verify(token, process.env.JWT_SECRET as string) as DecodedToken;

    if (!decoded) {
     res.status(401).json({ message: "Unauthorized - Invalid Token" });
    return
    }
    const user = await User.findById(decoded.userId).select("-password");

    if (!user) {
       res.status(404).json({ message: "User not found" });
    return
      }

    req.user = user;
    next();
  } catch (error:unknown) {
    const message = error instanceof Error ? error.message :" Unknown Error"
    console.log("Error in protectRoute middleware", message);
    res.status(500).json({ message: "Internal server error" });
  }
};
