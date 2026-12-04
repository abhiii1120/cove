import { userModel } from "../models/user.model.js";

class UserDao {

    async createUser(input: {
        name: string;
        email: string;
        passwordHash?: string | null;
        googleId?: string;
        authProvider?: "local" | "google";
        avatar?: string | null;
    }){
        const user = await userModel.create(input);
        return user;
    }

    async findByEmail(email:string){
        return userModel.findOne({email:email.toLowerCase()});
    }

    async findByGoogleId(googleId: string){
        return userModel.findOne({ googleId });
    }

    async findById(userId:string){
        return userModel.findById(userId);
    }

    async linkGoogleAccount(
        userId: string,
        input: { googleId: string; avatar?: string | null },
    ){
        const update: { googleId: string; avatar?: string } = {
            googleId: input.googleId,
        };
        if (input.avatar) {
            update.avatar = input.avatar;
        }
        return userModel.findByIdAndUpdate(
            userId,
            { $set: update },
            { returnDocument: "after" },
        );
    }
   
}

export const userDao = new UserDao();