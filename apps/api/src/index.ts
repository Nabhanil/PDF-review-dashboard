import express from "express";
import mongoose from "mongoose";
import multer from "multer";
import "dotenv/config";
import PdfModel from "./models/pdfSchema.js";
import ExtractedInvoice from "./models/extractInvoiceSchema.js";
import { GoogleGenAI } from "@google/genai";
import pdf from "pdf-parse-fixed";
import cors from 'cors'
import connectToDatabase from "./models/db.js";
import serverless from "serverless-http";

const app = express();
const ai = new GoogleGenAI({});

app.use(express.json());

app.use(cors({
  origin: "https://parsely-web.vercel.app",
  methods: ["GET","POST","PUT","DELETE"],
}));

const storage = multer.memoryStorage();

const upload = multer({
  storage,
  fileFilter: (req, file, cb) => {
    if (file.mimetype === "application/pdf") {
      cb(null, true);
    } else {
      console.log("Only pdf's are allowed");
      cb(null, false);
    }
  },
  limits: { fileSize: 25 * 1024 * 1024 }, // 25MB limit
});

app.get("/", (req, res) => {
  res.json({
    message: "Route Working well",
  });
});

app.post("/upload", upload.single("files"), async (req, res) => {
  try {
    await connectToDatabase()
    if (!req.file) {
      return res.status(400).json({ message: "No file uploaded" });
    }

    // Create a new document
    const newPdf = new PdfModel({
      fileName: req.file.originalname,
      fileData: req.file.buffer,
      contentType: req.file.mimetype,
    });

    // Save to database
    await newPdf.save();

    res
      .status(200)
      .json({ message: "PDF uploaded successfully", id: newPdf._id });
  } catch (error) {
    res.status(500).json({ message: "Error uploading PDF", error: error });
  }
});

app.get("/pdf/:id", async (req, res) => {
  try {
    await connectToDatabase()
    const pdf = await PdfModel.findById(req.params.id);
    if (!pdf) return res.status(404).json({ message: "PDF not found" });

    res.set("Content-Type", pdf.contentType);
    res.send(pdf.fileData);
  } catch (error) {
    res.status(500).json({ message: "Error fetching PDF", error });
  }
});

app.post("/extract", async (req, res) => {
  try {
    await connectToDatabase()
    const { fileId, model } = req.body;

    if (!fileId || !model) {
      return res.status(400).json({ error: "fileId and model are required" });
    }

    // 1. Fetch PDF document from DB
    const pdfDoc = await PdfModel.findById(fileId);
    if (!pdfDoc) {
      return res.status(404).json({ error: "File not found" });
    }

    // 2. Extract text from PDF
    const data = await pdf(
      Buffer.isBuffer(pdfDoc.fileData)
        ? pdfDoc.fileData
        : Buffer.from(pdfDoc.fileData)
    );
    const rawText = data.text;
    console.log("Raw Text Length:", rawText.length);
    console.log("Raw Text Sample:", rawText.slice(0, 200));

    // 3. Send extracted text to Gemini AI for structured JSON
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: [
        {
          role: "user",
          parts: [
            {
              text: `Extract the following invoice text into JSON with this exact structure no commnetary:
{
  "fileId": "${fileId}",
  "fileName": "${pdfDoc.fileName}",
  "vendor": { "name": "", "address": "", "taxId": "" },
  "invoice": {
    "number": "",
    "date": "",
    "currency": "",
    "subtotal": 0,
    "taxPercent": 0,
    "total": 0,
    "poNumber": "",
    "poDate": "",
    "lineItems": [
      { "description": "", "unitPrice": 0, "quantity": 0, "total": 0 }
    ]
  }
}
Here is the extracted text:
${rawText}`,
            },
          ],
        },
      ],
    });

    // 4. Parse Gemini's response safely
    let structuredData;
    const resultType = response.text as string;
    try {
      const cleaned = resultType
        .replace(/```json/, "")
        .replace(/```/, "")
        .replace(/^[^\{]*\{/, "{")
        .replace(/\}[^\}]*$/, "}");

      structuredData = JSON.parse(cleaned);
    } catch (err) {
      console.error("Extraction Error: Response is not valid JSON");
      console.error("Raw response:", response.text);
      return res.status(500).json({ error: "AI response is not valid JSON" });
    }

    // 5. Save extracted data into ExtractedInvoice collection
    const newExtracted = new ExtractedInvoice({
      fileId: pdfDoc._id,
      fileName: pdfDoc.fileName,
      vendor: structuredData.vendor,
      invoice: structuredData.invoice,
      updatedAt: new Date(),
    });

    await newExtracted.save();

    res.status(200).json({ success: true, data: newExtracted });
  } catch (error) {
    console.error("Extraction Error:", error);
    res.status(500).json({ error: "Failed to extract PDF data" });
  }
});

app.get("/invoices/", async (req, res) => {
  try {
    await connectToDatabase()
    const searchQuery = req.query.q;
    let filter = {};

    // If ?q= is provided, search in invoice number (or other fields)
    if (searchQuery) {
      filter = { "invoice.number": { $regex: searchQuery, $options: "i" } };
    }

    const invoices = await ExtractedInvoice.find(filter);

    if (invoices.length > 0) {
      // Return an array of invoice objects
      const invoiceList = invoices.map((inv) => inv.invoice);
      res.status(200).json({
        message: "Invoices fetch successful",
        response: invoiceList,
      });
    } else {
      res.status(404).json({
        message: "No invoices found",
      });
    }
  } catch (error) {
    res.status(500).json({
      message: "Invoice fetch failed",
      error,
    });
  }
});

app.get("/invoice/:id", async (req, res) => {
  try {
    await connectToDatabase()
    const id = req.params.id;

    const invoice = await ExtractedInvoice.findById(id);

    if (!invoice) {
      return res.status(404).json({
        message: "Invoice not found",
      });
    }
    res.status(200).json({
      message: "Invoice fetched successfull",
      invoice,
    });
  } catch (error) {
    res.status(500).json({
      message: "Invoice fetch failed",
      error,
    });
  }
});

app.put("/invoice/:id", async (req, res) => {
  try {
    await connectToDatabase()
    const id = req.params.id;
    const updateData = req.body;

    // Check if the invoice exists
    const existingInvoice = await ExtractedInvoice.findById(id);
    if (!existingInvoice) {
      return res.status(404).json({
        success: false,
        message: "Invoice not found",
      });
    }

    // Handle nested updates safely
    const updateQuery: Record<string, any> = {};

    if (updateData.vendor) {
      for (const key in updateData.vendor) {
        updateQuery[`vendor.${key}`] = updateData.vendor[key];
      }
    }

    if (updateData.invoice) {
      for (const key in updateData.invoice) {
        // If updating lineItems completely
        if (
          key === "lineItems" &&
          Array.isArray(updateData.invoice.lineItems)
        ) {
          updateQuery["invoice.lineItems"] = updateData.invoice.lineItems;
        } else {
          updateQuery[`invoice.${key}`] = updateData.invoice[key];
        }
      }
    }

    // Update the invoice document
    const updatedInvoice = await ExtractedInvoice.findByIdAndUpdate(
      id,
      { $set: updateQuery },
      { new: true, runValidators: true }
    );

    res.status(200).json({
      success: true,
      message: "Invoice updated successfully",
      data: updatedInvoice,
    });
  } catch (error) {
    console.error("Error updating invoice:", error);
    res.status(500).json({
      success: false,
      message: "Server error while updating invoice",
      error,
    });
  }
});

app.delete("/invoice/:id", async (req, res) => {
  try {
    await connectToDatabase()
    const { id } = req.params;

    // Find and delete the invoice
    const deletedInvoice = await ExtractedInvoice.findByIdAndDelete(id);

    if (!deletedInvoice) {
      return res.status(404).json({
        success: false,
        message: "Invoice not found",
      });
    }

    res.status(200).json({
      success: true,
      message: "Invoice deleted successfully",
      deletedInvoice,
    });
  } catch (error) {
    console.error("Error updating invoice:", error);
    res.status(500).json({
      success: false,
      message: "Server error while updating invoice",
      error,
    });
  }
});

// const main = async () => {
//   try {
//     const mongoResponse = await mongoose.connect(process.env.MONGO_URI!, {
//       dbName: "flowbitai",
//     });
//     if (mongoResponse) {
//       app.listen(process.env.PORT, () => {
//         console.log(`server running in : ${process.env.PORT}`);
//       });
//     }
//     console.log("✅ MongoDB connected");
//   } catch (err) {
//     console.error("❌ MongoDB connection error:", err);
//   }
// };

// main();

export default serverless(app);