import { useState } from 'react';
import { FileText, Download, CheckCircle2 } from 'lucide-react';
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
} from '../../components/index.js';
import { certificatesApi } from './api.js';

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
      const result = await certificatesApi.importQuestions(questionnaireId, csvText);
      setResult(result);
      setErrors(result.errors || []);
      toast.success('Import Complete', `Successfully imported ${result.imported} questions`);
      if (onSuccess) onSuccess(result);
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
        <Card className="bg-primary-50 border-primary-200">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-primary-100 rounded-lg text-primary-600">
                <FileText className="w-5 h-5" />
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
            className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${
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
            className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${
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
                <label htmlFor="csv-text" className="block text-sm font-medium text-muted mb-2">
                  Paste CSV Content
                </label>
                <textarea
                  id="csv-text"
                  value={csvText}
                  onChange={e => setCsvText(e.target.value)}
                  placeholder={`Paste your CSV here...

${SAMPLE_CSV}`}
                  rows={15}
                  className="font-mono text-sm w-full px-3 py-2 border border-muted rounded-lg focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent"
                />
              </div>

              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleDownloadSample}
                  icon={<Download className="w-4 h-4 mr-1" />}
                >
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
              <div className="border-2 border-dashed border-muted rounded-lg p-8 text-center">
                <input
                  type="file"
                  accept=".csv,text/csv"
                  onChange={handleFileUpload}
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                />
                <div className="flex flex-col items-center gap-3">
                  <FileText className="w-12 h-12 text-muted" />
                  <p className="text-muted">Drag and drop a CSV file here, or click to browse</p>
                  <p className="text-sm text-muted">Max file size: 5MB</p>
                </div>
              </div>
              {csvText && (
                <div className="p-3 bg-green-50 border border-green-200 rounded-lg">
                  <p className="text-sm text-green-800 font-medium">File loaded successfully</p>
                  <p className="text-xs text-green-700 mt-1">
                    Click &quot;Import Questions&quot; to proceed
                  </p>
                </div>
              )}
            </div>
          )}

          <div className="flex justify-end gap-3 pt-4 border-t">
            <Button variant="outline" onClick={handleClose} disabled={loading}>
              Cancel
            </Button>
            <Button
              onClick={handleImport}
              disabled={loading || !csvText.trim()}
              className="w-full md:w-auto"
            >
              {loading ? (
                <>
                  <svg className="animate-spin -ml-1 mr-2 h-4 w-4" fill="none" viewBox="0 0 24 24">
                    <circle
                      className="opacity-25"
                      cx="12"
                      cy="12"
                      r="10"
                      stroke="currentColor"
                      strokeWidth="4"
                    />
                    <path
                      className="opacity-75"
                      fill="currentColor"
                      d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
                    />
                  </svg>
                  Importing...
                </>
              ) : (
                'Import Questions'
              )}
            </Button>
          </div>

          {result && (
            <Card className="border-success">
              <CardHeader>
                <CardTitle className="text-success flex items-center gap-2">
                  <CheckCircle2 className="w-5 h-5" />
                  Import Complete
                </CardTitle>
                <CardDescription>Successfully imported {result.imported} questions</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  <div className="grid gap-4 md:grid-cols-3">
                    <Card className="bg-green-50 border-green-200">
                      <CardContent className="p-4 text-center">
                        <p className="text-2xl font-bold text-success">{result.imported}</p>
                        <p className="text-sm text-muted">Questions Imported</p>
                      </CardContent>
                    </Card>
                    <Card className="bg-red-50 border-red-200">
                      <CardContent className="p-4 text-center">
                        <p className="text-2xl font-bold text-danger">{errors.length}</p>
                        <p className="text-sm text-muted">Errors</p>
                      </CardContent>
                    </Card>
                    <Card className="bg-blue-50 border-blue-200">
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
                      <div className="max-h-48 overflow-y-auto space-y-1">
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
                      <div className="max-h-48 overflow-y-auto space-y-1">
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
