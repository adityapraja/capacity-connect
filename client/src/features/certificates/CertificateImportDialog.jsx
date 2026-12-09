'use client';

import { useState } from 'react';
import { CheckCircle2, Download, FileText } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Modal,
  useToast,
} from '@/components';
import { certificatesApi } from './api';

const SAMPLE_CSV = `order,text,marks,negativeMarks,optionA,optionB,optionC,optionD,optionE,optionF,correctOptions
1,"What is the capital of France?",1,0,Paris,London,Berlin,Madrid,,,"a"
2,"Which planet is known as the Red Planet?",1,0,Venus,Mars,Jupiter,Saturn,,,"b"
3,"What is 2 + 2?",1,0,3,4,5,6,,,"b"`;

export function CertificateImportDialog({
  isOpen,
  onClose,
  questionnaireId,
  questionnaireTitle,
  onSuccess,
}) {
  const toast = useToast();
  const [csvText, setCsvText] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [errors, setErrors] = useState([]);
  const [activeTab, setActiveTab] = useState('paste');

  const handleFileUpload = e => {
    const file = e.target.files[0];
    if (!file) return;

    if (!file.name.endsWith('.csv') && file.type !== 'text/csv') {
      toast.error('Invalid File', 'Please upload a CSV file');
      return;
    }

    const reader = new FileReader();
    reader.onload = event => {
      setCsvText(event.target.result);
      setActiveTab('paste');
    };
    reader.readAsText(file);
  };

  const handleImport = async () => {
    if (!csvText.trim()) {
      toast.error('No Data', 'Please paste CSV text or upload a file');
      return;
    }

    setLoading(true);
    try {
      const importResult = await certificatesApi.importQuestions(questionnaireId, csvText);
      setResult(importResult);
      setErrors(importResult.errors || []);
      toast.success('Import Complete', `Successfully imported ${importResult.imported} questions`);
      if (onSuccess) onSuccess(importResult);
    } catch (err) {
      toast.error(
        'Import Failed',
        err.response?.data?.error?.message || 'Failed to import questions'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleDownloadSample = () => {
    const blob = new Blob([SAMPLE_CSV], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'sample_questions.csv';
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  };

  const resetForm = () => {
    setCsvText('');
    setResult(null);
    setErrors([]);
  };

  const handleClose = () => {
    onClose();
    resetForm();
  };

  if (!isOpen) return null;

  return (
    <Modal isOpen onClose={handleClose} size="xl" title="Import Questions from CSV">
      <div className="space-y-6">
        <Card className="border-primary-200 bg-primary-50">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="rounded-lg bg-primary-100 p-2 text-primary-600">
                <FileText className="h-5 w-5" />
              </div>
              <div>
                <p className="font-medium">Import Questions for: {questionnaireTitle}</p>
                <p className="text-sm text-muted">Paste CSV text or upload a .csv file</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <div className="flex border-b border-muted">
          <button
            type="button"
            className={`border-b-2 px-4 py-2 text-sm font-medium transition-colors ${
              activeTab === 'paste'
                ? 'border-primary text-primary'
                : 'border-transparent text-muted hover:text-primary'
            }`}
            onClick={() => setActiveTab('paste')}
          >
            Paste CSV Text
          </button>
          <button
            type="button"
            className={`border-b-2 px-4 py-2 text-sm font-medium transition-colors ${
              activeTab === 'file'
                ? 'border-primary text-primary'
                : 'border-transparent text-muted hover:text-primary'
            }`}
            onClick={() => setActiveTab('file')}
          >
            Upload CSV File
          </button>
        </div>

        <div className="space-y-4 pt-4">
          {activeTab === 'paste' && (
            <div className="space-y-4">
              <div>
                <label htmlFor="csv-text" className="mb-2 block text-sm font-medium text-muted">
                  Paste CSV Content
                </label>
                <textarea
                  id="csv-text"
                  value={csvText}
                  onChange={e => setCsvText(e.target.value)}
                  placeholder={`Paste your CSV here...

${SAMPLE_CSV}`}
                  rows={15}
                  className="w-full rounded-lg border border-muted px-3 py-2 font-mono text-sm focus:border-transparent focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>

              <div className="flex items-center gap-2">
                <Button variant="outline" size="sm" onClick={handleDownloadSample}>
                  <Download className="mr-1 h-4 w-4" />
                  Download Sample CSV
                </Button>
                <span className="text-sm text-muted">
                  Required columns: order, text, correctOptions. Optional: marks, negativeMarks,
                  optionA-F
                </span>
              </div>
            </div>
          )}

          {activeTab === 'file' && (
            <div className="space-y-4">
              <div className="relative rounded-lg border-2 border-dashed border-muted p-8 text-center">
                <input
                  type="file"
                  accept=".csv,text/csv"
                  onChange={handleFileUpload}
                  className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                />
                <div className="flex flex-col items-center gap-3">
                  <FileText className="h-12 w-12 text-muted" />
                  <p className="text-muted">Drag and drop a CSV file here, or click to browse</p>
                  <p className="text-sm text-muted">Max file size: 5MB</p>
                </div>
              </div>
              {csvText && (
                <div className="rounded-lg border border-green-200 bg-green-50 p-3">
                  <p className="text-sm font-medium text-green-800">File loaded successfully</p>
                  <p className="mt-1 text-xs text-green-700">
                    Click &quot;Import Questions&quot; to proceed
                  </p>
                </div>
              )}
            </div>
          )}

          <div className="flex justify-end gap-3 border-t pt-4">
            <Button variant="outline" onClick={handleClose} disabled={loading}>
              Cancel
            </Button>
            <Button
              onClick={handleImport}
              disabled={loading || !csvText.trim()}
              loading={loading}
              className="w-full md:w-auto"
            >
              {loading ? 'Importing...' : 'Import Questions'}
            </Button>
          </div>

          {result && (
            <Card className="border-success">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-success">
                  <CheckCircle2 className="h-5 w-5" />
                  Import Complete
                </CardTitle>
                <CardDescription>Successfully imported {result.imported} questions</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  <div className="grid gap-4 md:grid-cols-3">
                    <Card className="border-green-200 bg-green-50">
                      <CardContent className="p-4 text-center">
                        <p className="text-2xl font-bold text-success">{result.imported}</p>
                        <p className="text-sm text-muted">Questions Imported</p>
                      </CardContent>
                    </Card>
                    <Card className="border-red-200 bg-red-50">
                      <CardContent className="p-4 text-center">
                        <p className="text-2xl font-bold text-danger">{errors.length}</p>
                        <p className="text-sm text-muted">Errors</p>
                      </CardContent>
                    </Card>
                    <Card className="border-blue-200 bg-blue-50">
                      <CardContent className="p-4 text-center">
                        <p className="text-2xl font-bold text-primary">
                          {result.questions?.length || 0}
                        </p>
                        <p className="text-sm text-muted">Total in Result</p>
                      </CardContent>
                    </Card>
                  </div>

                  {errors.length > 0 && (
                    <div className="space-y-2">
                      <h4 className="font-medium text-danger">Errors:</h4>
                      <div className="max-h-48 space-y-1 overflow-y-auto">
                        {errors.map((err, idx) => (
                          <Badge key={idx} variant="danger" className="text-xs">
                            Row {err.row}: {err.error}
                          </Badge>
                        ))}
                      </div>
                    </div>
                  )}

                  {result.questions && result.questions.length > 0 && (
                    <div className="space-y-2">
                      <h4 className="font-medium">Imported Questions:</h4>
                      <div className="max-h-48 space-y-1 overflow-y-auto">
                        {result.questions.map(q => (
                          <Badge key={q.id} variant="outline" className="text-xs">
                            Q{q.order}: {q.text.substring(0, 50)}...
                          </Badge>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </Modal>
  );
}

export default CertificateImportDialog;
