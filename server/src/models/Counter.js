import mongoose from 'mongoose';

const counterSchema = new mongoose.Schema({
  _id: { type: String, required: true },
  seq: { type: Number, default: 100 },
});

const Counter = mongoose.model('Counter', counterSchema);

export async function nextChangeNumber() {
  const updated = await Counter.findByIdAndUpdate(
    'changeRequest',
    { $inc: { seq: 1 } },
    { new: true, upsert: true }
  );
  return `RF-${updated.seq}`;
}

export default Counter;
