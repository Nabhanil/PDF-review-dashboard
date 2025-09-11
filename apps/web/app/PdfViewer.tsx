"use client";

import React, { useState } from "react";
import { Document, Page, pdfjs } from "react-pdf";
import { Button } from "@/components/button";


pdfjs.GlobalWorkerOptions.workerSrc = new URL(
  "pdfjs-dist/legacy/build/pdf.worker.min.mjs",
  import.meta.url
).toString();

const PDFViewer = ({ fileUrl }: { fileUrl: string }) => {
  const [numPages, setNumPages] = useState<number | null>(null);
  const [pageNumber, setPageNumber] = useState(1);

  const onDocumentLoadSuccess = ({ numPages }: { numPages: number }) => {
    setNumPages(numPages);
  };

  return (
    <div className="flex flex-col items-center space-y-4">
      <Document
        file={fileUrl}
        onLoadSuccess={onDocumentLoadSuccess}
        className="border rounded shadow-md"
      >
        <Page pageNumber={pageNumber} />
      </Document>

      <div className="flex items-center space-x-2">
        <Button
          onClick={() => setPageNumber((prev) => Math.max(prev - 1, 1))}
          disabled={pageNumber <= 1}
        >
          Previous
        </Button>
        <span>
          Page {pageNumber} of {numPages || "..."}
        </span>
        <Button
          onClick={() =>
            setPageNumber((prev) => (numPages ? Math.min(prev + 1, numPages) : prev))
          }
          disabled={!numPages || pageNumber >= (numPages || 0)}
        >
          Next
        </Button>
      </div>
    </div>
  );
};

export default PDFViewer;
