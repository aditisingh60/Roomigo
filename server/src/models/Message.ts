import { Schema, model } from 'mongoose';
const messageSchema = new Schema({
  conversation: { type: Schema.Types.ObjectId, ref: 'Conversation', required: true, index: true },
  sender: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  text: { type: String, maxlength: 4000, default: '' },
  imageUrl: { type: String, maxlength: 2048 },
  readBy: [{ type: Schema.Types.ObjectId, ref: 'User' }],
}, { timestamps: true, versionKey: false });
messageSchema.index({ conversation: 1, createdAt: -1 });
export const Message = model('Message', messageSchema);
