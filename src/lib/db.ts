import mongoose from 'mongoose';

const MONGODB_URI = process.env.MONGODB_URI || '';

let cached = (global as typeof globalThis & {
    mongoose?: { conn: typeof mongoose | null; promise: Promise<typeof mongoose> | null };
}).mongoose;

if (!cached) {
    cached = (global as typeof globalThis & {
        mongoose?: { conn: typeof mongoose | null; promise: Promise<typeof mongoose> | null };
    }).mongoose = { conn: null, promise: null };
}

async function dbConnect() {
    if (!MONGODB_URI) {
        throw new Error('MONGODB_URI not configured; using local fallback persistence.');
    }

    if (cached!.conn) {
        return cached!.conn;
    }

    if (!cached!.promise) {
        const opts = {
            bufferCommands: false,
            serverSelectionTimeoutMS: 2500,
            connectTimeoutMS: 2500,
        };

        cached!.promise = mongoose.connect(MONGODB_URI, opts).then((m) => m);
    }

    try {
        cached!.conn = await cached!.promise;
    } catch (err) {
        cached!.promise = null;
        throw err;
    }

    return cached!.conn;
}

export default dbConnect;
