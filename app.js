const express = require("express");
const multer = require("multer");
const path = require("path");
const fs = require("fs");
const PDFServicesSdk = require("@adobe/pdfservices-node-sdk");
const cors = require("cors");

const app = express();
const PORT = 5000;

// Enable CORS
app.use(cors());

// Multer setup for file uploads
const upload = multer({ dest: "uploads/" });

// Simple logger function
const log = (message) => {
  const timestamp = new Date().toISOString();
  console.log(`[${timestamp}] ${message}`);
};

// Endpoint to convert PDF to Word
app.post("/convert-pdf", upload.single("file"), async (req, res) => {
  if (!req.file) {
    return res.status(400).send("No file uploaded.");
  }

  const pdfFilePath = req.file.path;
  const wordFilePath = `converted-${Date.now()}.docx`;

  let readStream;
  try {
    log("PDF file received for conversion.");

    // Replace with your actual Adobe credentials
    const clientId = "c470a26aa24a4c04a0e97af9b96f774e"; // Your actual client ID
    const clientSecret = "p8e-_RZVJZlBDp270f1cKXf6ppqIHu6vGdm5"; // Your actual client secret

    // Load credentials for Adobe PDF Services API using Service Principal Credentials
    const credentials = new PDFServicesSdk.ServicePrincipalCredentials({
      clientId: clientId,
      clientSecret: clientSecret,
    });

    log("Adobe PDF Services credentials loaded successfully.");

    // Create a PDF Services instance
    const pdfServices = new PDFServicesSdk.PDFServices({ credentials });

    // Create asset from uploaded PDF
    readStream = fs.createReadStream(pdfFilePath);
    const inputAsset = await pdfServices.upload({
      readStream,
      mimeType: PDFServicesSdk.MimeType.PDF,
    });

    // Create parameters for the job (converting to DOCX)
    const params = new PDFServicesSdk.ExportPDFParams({
      targetFormat: PDFServicesSdk.ExportPDFTargetFormat.DOCX,
    });

    // Create a new job instance
    const job = new PDFServicesSdk.ExportPDFJob({ inputAsset, params });

    // Submit the job and get the job result
    const pollingURL = await pdfServices.submit({ job });
    const pdfServicesResponse = await pdfServices.getJobResult({
      pollingURL,
      resultType: PDFServicesSdk.ExportPDFResult,
    });

    // Get content from the resulting asset(s)
    const resultAsset = pdfServicesResponse.result.asset;
    const streamAsset = await pdfServices.getContent({ asset: resultAsset });

    // Creates an output stream and copy the asset's content to it
    const outputFilePath = path.join(__dirname, wordFilePath);
    log(`Saving asset at ${outputFilePath}`);
    const outputStream = fs.createWriteStream(outputFilePath);
    streamAsset.readStream.pipe(outputStream);

    // Wait until the file has been written
    outputStream.on("finish", () => {
      // Instead of sending a file as a response, send the file URL to the client
      const filePath = path.join(__dirname, wordFilePath);

      res.download(filePath, wordFilePath, (err) => {
        if (err) {
          log("File download error: " + err.message);
        } else {
          log("Word file successfully sent to client.");
        }
      });
    });
  } catch (err) {
    log("Error during PDF to Word conversion: " + err.message);
    res.status(500).send("Conversion failed.");
  } finally {
    readStream?.destroy();
  }
});

// Start the server
app.listen(PORT, () => {
  log(`Server running on http://localhost:${PORT}`);
});
