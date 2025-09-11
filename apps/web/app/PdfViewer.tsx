"use client";

import { Viewer } from "@react-pdf-viewer/core";
import "@react-pdf-viewer/core/lib/styles/index.css";

const PDFViewer = ({ fileUrl }: { fileUrl: string }) => {
  return (
    <div className="h-[800px] w-full border rounded shadow-md">
      <Viewer fileUrl={fileUrl} />
    </div>
  );
};

export default PDFViewer;
