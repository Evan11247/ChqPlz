import React from 'react';
import ReactMarkdown from 'react-markdown';
import { bpmnXml, docMarkdown } from '@/components/documentation/DocContent';
import { Button } from '@/components/ui/button';
import { Download, FileText, Activity, ArrowLeft } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { createPageUrl } from '@/utils';

export default function Documentation() {
  const navigate = useNavigate();

  const downloadFile = (content, filename, mimeType) => {
    const blob = new Blob([content], { type: mimeType });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    window.URL.revokeObjectURL(url);
    document.body.removeChild(a);
  };

  return (
    <div className="min-h-screen bg-gray-50 p-6 md:p-12">
      <div className="max-w-5xl mx-auto">
        <div className="mb-8 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Button variant="outline" onClick={() => navigate(createPageUrl('Dashboard'))}>
              <ArrowLeft className="w-4 h-4 mr-2" /> Back
            </Button>
            <h1 className="text-3xl font-bold text-gray-900">System Documentation</h1>
          </div>
          <div className="flex gap-3">
            <Button 
              onClick={() => downloadFile(bpmnXml, 'chqplz_process.bpmn', 'text/xml')}
              className="bg-blue-600 hover:bg-blue-700 text-white"
            >
              <Activity className="w-4 h-4 mr-2" />
              Download BPMN XML
            </Button>
            <Button 
              onClick={() => downloadFile(docMarkdown, 'chqplz_documentation.md', 'text/markdown')}
              variant="outline"
            >
              <FileText className="w-4 h-4 mr-2" />
              Download Markdown
            </Button>
          </div>
        </div>

        <div className="bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
          <div className="max-h-[70vh] overflow-y-auto">
            <div className="p-8 prose prose-blue max-w-none">
              <ReactMarkdown
                components={{
                  code: ({node, inline, className, children, ...props}) => {
                    const match = /language-(\w+)/.exec(className || '')
                    return !inline && match ? (
                      <div className="bg-slate-900 text-slate-50 rounded-lg p-4 overflow-x-auto my-4">
                        <code className={className} {...props}>
                          {children}
                        </code>
                      </div>
                    ) : (
                      <code className="bg-gray-100 px-1 py-0.5 rounded text-sm font-mono text-red-500" {...props}>
                        {children}
                      </code>
                    )
                  }
                }}
              >
                {docMarkdown}
              </ReactMarkdown>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}