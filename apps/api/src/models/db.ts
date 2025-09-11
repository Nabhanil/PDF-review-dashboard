import mongoose from "mongoose";

declare global {
  // eslint-disable-next-line no-var
  var mongoose: { conn: typeof mongoose | null; promise: Promise<typeof mongoose> | null } | undefined;
}

let cached = global.mongoose;

if (!cached) cached = global.mongoose = { conn: null, promise: null };

async function connectToDatabase() {
    //@ts-ignore
  if (cached.conn) return cached.conn;
//@ts-ignore
  if (!cached.promise) {
    //@ts-ignore
    cached.promise = mongoose.connect(process.env.MONGO_URI!, {
      dbName: "flowbitai",
    }).then((mongoose) => {
      return mongoose;
    });
  }
  //@ts-ignore
  cached.conn = await cached.promise;
  //@ts-ignore
  return cached.conn;
}

export default connectToDatabase;
