"use client";

import React, { useState, useRef } from "react";
import {
  Upload,
  FileText,
  Save,
  Trash2,
  Download,
  Eye,
  AlertCircle,
  CheckCircle,
  Loader,
} from "lucide-react";
import { Button } from "@/components/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/card";
import { Input } from "@/components/input";
import { Label } from "@/components/label";
import { Textarea } from "@/components/textarea";
import { Badge } from "@/components/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/dialog";
import dynamic from "next/dynamic";

// Disable SSR for PDFViewer
const PDFViewer = dynamic(() => import("./PdfViewer"), {
  ssr: false,
});

// Types based on your backend schema
interface Vendor {
  name: string;
  address: string;
  taxId: string;
}

interface LineItem {
  description: string;
  unitPrice: number;
  quantity: number;
  total: number;
}

interface Invoice {
  number: string;
  date: string;
  currency: string;
  subtotal: number;
  taxPercent: number;
  total: number;
  poNumber: string;
  poDate: string;
  lineItems: LineItem[];
}

interface ExtractedInvoice {
  _id?: string;
  fileId: string;
  fileName: string;
  vendor: Vendor;
  invoice: Invoice;
  updatedAt?: string;
}

const InvoicePDFExtractor = () => {
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [pdfUrl, setPdfUrl] = useState("");
  const [uploadedFileId, setUploadedFileId] = useState<string | null>(null);
  const [extractedInvoice, setExtractedInvoice] =
    useState<ExtractedInvoice | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [isExtracting, setIsExtracting] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [toast, setToast] = useState({
    show: false,
    message: "",
    type: "success",
  });
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const API_BASE = process.env.NEXT_PUBLIC_API_URL;

  const showToast = (
    message: string,
    type: "success" | "error" = "success"
  ) => {
    setToast({ show: true, message, type });
    setTimeout(
      () => setToast({ show: false, message: "", type: "success" }),
      3000
    );
  };

  const handleFileUpload = async (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];
    if (!file) return;

    if (file.type !== "application/pdf") {
      showToast("Please select a valid PDF file", "error");
      return;
    }

    setIsUploading(true);
    const formData = new FormData();
    formData.append("files", file);

    try {
      const response = await fetch(`${API_BASE}/upload`, {
        method: "POST",
        body: formData,
      });

      const data = await response.json();

      if (response.ok) {
        setPdfFile(file);
        setUploadedFileId(data.id);

        // Create object URL for PDF viewer
        const url = URL.createObjectURL(file);
        setPdfUrl(url);

        showToast("PDF uploaded successfully!");
      } else {
        throw new Error(data.message || "Upload failed");
      }
    } catch (error) {
      console.error("Upload error:", error);
      showToast("Failed to upload PDF", "error");
    } finally {
      setIsUploading(false);
    }
  };

  const handleExtract = async () => {
    if (!uploadedFileId) {
      showToast("Please upload a PDF file first", "error");
      return;
    }

    setIsExtracting(true);

    try {
      const response = await fetch(`${API_BASE}/extract`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          fileId: uploadedFileId,
          model: "gemini-2.5-flash",
        }),
      });

      const data = await response.json();

      if (response.ok) {
        setExtractedInvoice(data.data);
        showToast("Invoice data extracted successfully!");
      } else {
        throw new Error(data.error || "Extraction failed");
      }
    } catch (error) {
      console.error("Extraction error:", error);
      showToast("Failed to extract invoice data", "error");
    } finally {
      setIsExtracting(false);
    }
  };

  const handleSave = async () => {
    if (!extractedInvoice || !extractedInvoice._id) {
      showToast("No data to save", "error");
      return;
    }

    setIsSaving(true);

    try {
      const response = await fetch(
        `${API_BASE}/invoice/${extractedInvoice._id}`,
        {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            vendor: extractedInvoice.vendor,
            invoice: extractedInvoice.invoice,
          }),
        }
      );

      const data = await response.json();

      if (response.ok) {
        showToast("Invoice data saved successfully!");
        // Update local state with response
        setExtractedInvoice(data.data);
      } else {
        throw new Error(data.message || "Save failed");
      }
    } catch (error) {
      console.error("Save error:", error);
      showToast("Failed to save invoice data", "error");
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!extractedInvoice?._id) {
      setShowDeleteDialog(false);
      clearAll();
      return;
    }

    try {
      const response = await fetch(
        `${API_BASE}/invoice/${extractedInvoice._id}`,
        {
          method: "DELETE",
        }
      );

      if (response.ok) {
        showToast("Invoice deleted successfully!");
      } else {
        const data = await response.json();
        throw new Error(data.message || "Delete failed");
      }
    } catch (error) {
      console.error("Delete error:", error);
      showToast("Failed to delete invoice", "error");
    } finally {
      setShowDeleteDialog(false);
      clearAll();
    }
  };

  const clearAll = () => {
    setPdfFile(null);
    setPdfUrl("");
    setUploadedFileId(null);
    setExtractedInvoice(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const updateVendorField = (field: keyof Vendor, value: string) => {
    if (!extractedInvoice) return;
    setExtractedInvoice({
      ...extractedInvoice,
      vendor: {
        ...extractedInvoice.vendor,
        [field]: value,
      },
    });
  };

  const updateInvoiceField = (field: keyof Invoice, value: any) => {
    if (!extractedInvoice) return;
    setExtractedInvoice({
      ...extractedInvoice,
      invoice: {
        ...extractedInvoice.invoice,
        [field]: value,
      },
    });
  };

  const updateLineItem = (index: number, field: keyof LineItem, value: any) => {
    if (!extractedInvoice) return;
    const newLineItems = [...extractedInvoice.invoice.lineItems];
    //@ts-ignore
    newLineItems[index] = {
      ...newLineItems[index],
      [field]: field === "description" ? value : parseFloat(value) || 0,
    };

    // Recalculate total for this line item
    if (field === "unitPrice" || field === "quantity") {
      //@ts-ignore
      newLineItems[index].total =
        newLineItems[index].unitPrice * newLineItems[index].quantity;
    }

    setExtractedInvoice({
      ...extractedInvoice,
      invoice: {
        ...extractedInvoice.invoice,
        lineItems: newLineItems,
      },
    });
  };

  const addLineItem = () => {
    if (!extractedInvoice) return;
    setExtractedInvoice({
      ...extractedInvoice,
      invoice: {
        ...extractedInvoice.invoice,
        lineItems: [
          ...extractedInvoice.invoice.lineItems,
          { description: "", unitPrice: 0, quantity: 0, total: 0 },
        ],
      },
    });
  };

  const removeLineItem = (index: number) => {
    if (!extractedInvoice) return;
    const newLineItems = extractedInvoice.invoice.lineItems.filter(
      (_, i) => i !== index
    );
    setExtractedInvoice({
      ...extractedInvoice,
      invoice: {
        ...extractedInvoice.invoice,
        lineItems: newLineItems,
      },
    });
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 to-gray-100 flex flex-col">
      {/* Header */}
      <div className="bg-white shadow-md border-b px-6 py-4 sticky top-0 z-40">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <FileText className="h-8 w-8 text-blue-600" />
            <div>
              <h1 className="text-2xl font-bold text-gray-900">
                Invoice PDF Extractor
              </h1>
              <p className="text-sm text-gray-600">
                Extract and edit invoice data from PDF documents
              </p>
            </div>
          </div>

          <div className="flex items-center space-x-2">
            <Button
              onClick={handleExtract}
              disabled={!uploadedFileId || isExtracting}
              className="bg-blue-600 hover:bg-blue-700 disabled:bg-blue-300"
            >
              {isExtracting ? (
                <>
                  <Loader className="h-4 w-4 animate-spin mr-2" />
                  Extracting...
                </>
              ) : (
                <>
                  <Download className="h-4 w-4 mr-2" />
                  Extract
                </>
              )}
            </Button>

            <Button
              onClick={handleSave}
              disabled={!extractedInvoice || isSaving}
              className="bg-green-600 hover:bg-green-700 disabled:bg-green-300"
            >
              {isSaving ? (
                <Loader className="h-4 w-4 animate-spin mr-2" />
              ) : (
                <Save className="h-4 w-4 mr-2" />
              )}
              Save
            </Button>

            <Button
              onClick={() => setShowDeleteDialog(true)}
              disabled={!pdfFile && !extractedInvoice}
              variant="destructive"
            >
              <Trash2 className="h-4 w-4 mr-2" />
              Delete
            </Button>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 flex">
        {/* Left Panel - PDF Viewer */}
        <div className="w-1/2 border-r flex flex-col">
          <div className="p-4 border-b bg-gray-50 flex items-center space-x-2">
            <input
            title="pdf file"
              ref={fileInputRef}
              type="file"
              accept=".pdf"
              onChange={handleFileUpload}
              className="hidden"
            />
            <Button
              onClick={() => fileInputRef.current?.click()}
              disabled={isUploading}
              variant="outline"
            >
              {isUploading ? (
                <Loader className="h-4 w-4 animate-spin mr-2" />
              ) : (
                <Upload className="h-4 w-4 mr-2" />
              )}
              {isUploading ? "Uploading..." : "Upload PDF"}
            </Button>
            {pdfFile && (
              <div className="flex items-center space-x-2 text-sm text-gray-600">
                <FileText className="h-4 w-4" />
                <span>{pdfFile.name}</span>
              </div>
            )}
          </div>

          <div className="flex-1 p-4 overflow-auto">
            {pdfUrl ? (
              <PDFViewer fileUrl={pdfUrl} />
            ) : (
              <div className="h-full border-2 border-dashed border-gray-300 rounded-lg flex items-center justify-center">
                <div className="text-center text-gray-500">
                  <FileText className="h-16 w-16 mx-auto mb-4 text-gray-400" />
                  <p className="text-lg font-medium mb-2">No PDF loaded</p>
                  <p className="text-sm">Upload a PDF file to get started</p>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right Panel - Invoice Form */}
        <div className="w-1/2 bg-white flex flex-col">
          <div className="p-4 border-b bg-gray-50">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-lg font-semibold text-gray-800">
                Extracted Invoice Data
              </h2>
              {extractedInvoice && (
                <Badge
                  variant="secondary"
                  className="bg-green-100 text-green-800 hover:bg-green-100"
                >
                  {extractedInvoice.fileName}
                </Badge>
              )}
            </div>
          </div>

          <div className="flex-1 p-4 overflow-y-auto">
            {extractedInvoice ? (
              <div className="space-y-6">
                {/* Vendor Information */}
                <Card>
                  <CardHeader>
                    <CardTitle className="text-lg">
                      Vendor Information
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div>
                      <Label
                        htmlFor="vendor-name"
                        className="text-sm font-medium"
                      >
                        Vendor Name
                      </Label>
                      <Input
                        id="vendor-name"
                        type="text"
                        value={extractedInvoice.vendor.name}
                        onChange={(e) =>
                          updateVendorField("name", e.target.value)
                        }
                        className="mt-1"
                      />
                    </div>
                    <div>
                      <Label
                        htmlFor="vendor-address"
                        className="text-sm font-medium"
                      >
                        Address
                      </Label>
                      <Textarea
                        id="vendor-address"
                        value={extractedInvoice.vendor.address}
                        onChange={(e) =>
                          updateVendorField("address", e.target.value)
                        }
                        rows={2}
                        className="mt-1"
                      />
                    </div>
                    <div>
                      <Label
                        htmlFor="vendor-taxid"
                        className="text-sm font-medium"
                      >
                        Tax ID
                      </Label>
                      <Input
                        id="vendor-taxid"
                        type="text"
                        value={extractedInvoice.vendor.taxId}
                        onChange={(e) =>
                          updateVendorField("taxId", e.target.value)
                        }
                        className="mt-1"
                      />
                    </div>
                  </CardContent>
                </Card>

                {/* Invoice Information */}
                <Card>
                  <CardHeader>
                    <CardTitle className="text-lg">
                      Invoice Information
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <Label
                          htmlFor="invoice-number"
                          className="text-sm font-medium"
                        >
                          Invoice Number
                        </Label>
                        <Input
                          id="invoice-number"
                          type="text"
                          value={extractedInvoice.invoice.number}
                          onChange={(e) =>
                            updateInvoiceField("number", e.target.value)
                          }
                          className="mt-1"
                        />
                      </div>
                      <div>
                        <Label
                          htmlFor="invoice-date"
                          className="text-sm font-medium"
                        >
                          Date
                        </Label>
                        <Input
                          id="invoice-date"
                          type="date"
                          value={extractedInvoice.invoice.date}
                          onChange={(e) =>
                            updateInvoiceField("date", e.target.value)
                          }
                          className="mt-1"
                        />
                      </div>
                      <div>
                        <Label
                          htmlFor="invoice-currency"
                          className="text-sm font-medium"
                        >
                          Currency
                        </Label>
                        <Input
                          id="invoice-currency"
                          type="text"
                          value={extractedInvoice.invoice.currency}
                          onChange={(e) =>
                            updateInvoiceField("currency", e.target.value)
                          }
                          className="mt-1"
                        />
                      </div>
                      <div>
                        <Label
                          htmlFor="tax-percent"
                          className="text-sm font-medium"
                        >
                          Tax Percent
                        </Label>
                        <Input
                          id="tax-percent"
                          type="number"
                          step="0.01"
                          value={extractedInvoice.invoice.taxPercent}
                          onChange={(e) =>
                            updateInvoiceField(
                              "taxPercent",
                              parseFloat(e.target.value) || 0
                            )
                          }
                          className="mt-1"
                        />
                      </div>
                      <div>
                        <Label
                          htmlFor="po-number"
                          className="text-sm font-medium"
                        >
                          PO Number
                        </Label>
                        <Input
                          id="po-number"
                          type="text"
                          value={extractedInvoice.invoice.poNumber}
                          onChange={(e) =>
                            updateInvoiceField("poNumber", e.target.value)
                          }
                          className="mt-1"
                        />
                      </div>
                      <div>
                        <Label
                          htmlFor="po-date"
                          className="text-sm font-medium"
                        >
                          PO Date
                        </Label>
                        <Input
                          id="po-date"
                          type="date"
                          value={extractedInvoice.invoice.poDate}
                          onChange={(e) =>
                            updateInvoiceField("poDate", e.target.value)
                          }
                          className="mt-1"
                        />
                      </div>
                    </div>
                  </CardContent>
                </Card>

                {/* Line Items */}
                <Card>
                  <CardHeader>
                    <div className="flex items-center justify-between">
                      <CardTitle className="text-lg">Line Items</CardTitle>
                      <Button
                        onClick={addLineItem}
                        size="sm"
                        className="bg-blue-600 hover:bg-blue-700"
                      >
                        Add Item
                      </Button>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-3">
                      {extractedInvoice.invoice.lineItems.map((item, index) => (
                        <Card
                          key={index}
                          className="border border-gray-100 bg-gray-50"
                        >
                          <CardContent className="p-3">
                            <div className="grid grid-cols-4 gap-2 mb-2">
                              <div className="col-span-4">
                                <Input
                                  type="text"
                                  placeholder="Description"
                                  value={item.description}
                                  onChange={(e) =>
                                    updateLineItem(
                                      index,
                                      "description",
                                      e.target.value
                                    )
                                  }
                                  className="text-sm"
                                />
                              </div>
                              <div>
                                <Input
                                  type="number"
                                  step="0.01"
                                  placeholder="Unit Price"
                                  value={item.unitPrice}
                                  onChange={(e) =>
                                    updateLineItem(
                                      index,
                                      "unitPrice",
                                      e.target.value
                                    )
                                  }
                                  className="text-sm"
                                />
                              </div>
                              <div>
                                <Input
                                  type="number"
                                  placeholder="Quantity"
                                  value={item.quantity}
                                  onChange={(e) =>
                                    updateLineItem(
                                      index,
                                      "quantity",
                                      e.target.value
                                    )
                                  }
                                  className="text-sm"
                                />
                              </div>
                              <div>
                                <Input
                                  type="number"
                                  step="0.01"
                                  placeholder="Total"
                                  value={item.total}
                                  onChange={(e) =>
                                    updateLineItem(
                                      index,
                                      "total",
                                      e.target.value
                                    )
                                  }
                                  className="text-sm bg-gray-100"
                                  readOnly
                                />
                              </div>
                              <div>
                                <Button
                                  onClick={() => removeLineItem(index)}
                                  variant="destructive"
                                  size="sm"
                                  className="w-full text-sm"
                                >
                                  Remove
                                </Button>
                              </div>
                            </div>
                          </CardContent>
                        </Card>
                      ))}
                    </div>
                  </CardContent>
                </Card>

                {/* Totals */}
                <Card>
                  <CardHeader>
                    <CardTitle className="text-lg">Totals</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="grid grid-cols-3 gap-4">
                      <div>
                        <Label
                          htmlFor="subtotal"
                          className="text-sm font-medium"
                        >
                          Subtotal
                        </Label>
                        <Input
                          id="subtotal"
                          type="number"
                          step="0.01"
                          value={extractedInvoice.invoice.subtotal}
                          onChange={(e) =>
                            updateInvoiceField(
                              "subtotal",
                              parseFloat(e.target.value) || 0
                            )
                          }
                          className="mt-1"
                        />
                      </div>
                      <div>
                        <Label htmlFor="total" className="text-sm font-medium">
                          Total
                        </Label>
                        <Input
                          id="total"
                          type="number"
                          step="0.01"
                          value={extractedInvoice.invoice.total}
                          onChange={(e) =>
                            updateInvoiceField(
                              "total",
                              parseFloat(e.target.value) || 0
                            )
                          }
                          className="mt-1 font-semibold"
                        />
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </div>
            ) : (
              <div className="h-full flex items-center justify-center">
                <div className="text-center text-gray-500">
                  <Eye className="h-16 w-16 mx-auto mb-4 text-gray-400" />
                  <p className="text-lg font-medium mb-2">
                    No invoice data extracted
                  </p>
                  <p className="text-sm">
                    Upload a PDF and click Extract to begin
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Delete Confirmation Dialog */}
      <Dialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center space-x-2">
              <AlertCircle className="h-5 w-5 text-red-600" />
              <span>Confirm Delete</span>
            </DialogTitle>
            <DialogDescription>
              This will delete the uploaded PDF and all extracted invoice data.
              This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setShowDeleteDialog(false)}
            >
              Cancel
            </Button>
            <Button variant="destructive" onClick={handleDelete}>
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Toast Notification */}
      {toast.show && (
        <div className="fixed bottom-4 right-4 z-50">
          <div
            className={`flex items-center space-x-3 px-4 py-3 rounded-lg shadow-lg ${
              toast.type === "success"
                ? "bg-green-600 text-white"
                : "bg-red-600 text-white"
            }`}
          >
            {toast.type === "success" ? (
              <CheckCircle className="h-5 w-5" />
            ) : (
              <AlertCircle className="h-5 w-5" />
            )}
            <span className="font-medium">{toast.message}</span>
          </div>
        </div>
      )}
    </div>
  );
};

export default InvoicePDFExtractor;
