import React, { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { 
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { 
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { 
  Key, 
  Plus, 
  RefreshCw, 
  Ban, 
  CheckCircle, 
  Eye,
  Copy,
  Loader2,
  Shield
} from "lucide-react";
import { base44 } from "@/api/base44Client";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { format } from "date-fns";

// Generate secure random API key
const generateApiKey = () => {
  const array = new Uint8Array(32);
  crypto.getRandomValues(array);
  return Array.from(array, byte => byte.toString(16).padStart(2, '0')).join('');
};

// Hash API key using SHA-256
const hashApiKey = async (rawKey) => {
  const msgBuffer = new TextEncoder().encode(rawKey);
  const hashBuffer = await crypto.subtle.digest('SHA-256', msgBuffer);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
};

export default function SubscribersManager() {
  const queryClient = useQueryClient();
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [keyModalOpen, setKeyModalOpen] = useState(false);
  const [generatedKey, setGeneratedKey] = useState('');
  const [formData, setFormData] = useState({
    businessName: '',
    contactName: '',
    email: '',
    plan: 'trial',
    monthlyRequestLimit: 5000,
    notes: ''
  });

  const { data: subscribers, isLoading } = useQuery({
    queryKey: ['apiClients'],
    queryFn: () => base44.entities.ApiClient.list('-created_date', 1000),
    initialData: [],
  });

  const createMutation = useMutation({
    mutationFn: async (data) => {
      const rawKey = generateApiKey();
      const keyHash = await hashApiKey(rawKey);
      
      const trialEndsAt = data.plan === 'trial' 
        ? new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString() 
        : null;

      await base44.entities.ApiClient.create({
        ...data,
        apiKeyHash: keyHash,
        trialEndsAt: trialEndsAt,
        status: 'active',
        totalRequests: 0,
        thisMonthRequests: 0
      });

      return rawKey;
    },
    onSuccess: (rawKey) => {
      queryClient.invalidateQueries({ queryKey: ['apiClients'] });
      setGeneratedKey(rawKey);
      setKeyModalOpen(true);
      setCreateModalOpen(false);
      setFormData({
        businessName: '',
        contactName: '',
        email: '',
        plan: 'trial',
        monthlyRequestLimit: 5000,
        notes: ''
      });
      toast.success('Subscriber created successfully');
    },
    onError: (error) => {
      toast.error(`Failed to create subscriber: ${error.message}`);
    }
  });

  const regenerateMutation = useMutation({
    mutationFn: async (client) => {
      const rawKey = generateApiKey();
      const keyHash = await hashApiKey(rawKey);
      
      await base44.entities.ApiClient.update(client.id, {
        apiKeyHash: keyHash
      });

      return rawKey;
    },
    onSuccess: (rawKey) => {
      queryClient.invalidateQueries({ queryKey: ['apiClients'] });
      setGeneratedKey(rawKey);
      setKeyModalOpen(true);
      toast.success('API key regenerated successfully');
    },
    onError: (error) => {
      toast.error(`Failed to regenerate key: ${error.message}`);
    }
  });

  const toggleStatusMutation = useMutation({
    mutationFn: async ({ client, newStatus }) => {
      await base44.entities.ApiClient.update(client.id, {
        status: newStatus
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['apiClients'] });
      toast.success('Status updated successfully');
    },
    onError: (error) => {
      toast.error(`Failed to update status: ${error.message}`);
    }
  });

  const handleCreate = () => {
    if (!formData.businessName || !formData.email) {
      toast.error('Business name and email are required');
      return;
    }
    createMutation.mutate(formData);
  };

  const copyToClipboard = (text) => {
    navigator.clipboard.writeText(text);
    toast.success('API key copied to clipboard');
  };

  const getStatusColor = (status) => {
    switch (status) {
      case 'active': return 'bg-green-100 text-green-800 border-green-200';
      case 'suspended': return 'bg-yellow-100 text-yellow-800 border-yellow-200';
      case 'revoked': return 'bg-red-100 text-red-800 border-red-200';
      default: return 'bg-gray-100 text-gray-800 border-gray-200';
    }
  };

  const getPlanColor = (plan) => {
    switch (plan) {
      case 'trial': return 'bg-blue-100 text-blue-800 border-blue-200';
      case 'standard': return 'bg-purple-100 text-purple-800 border-purple-200';
      case 'premium': return 'bg-orange-100 text-orange-800 border-orange-200';
      default: return 'bg-gray-100 text-gray-800 border-gray-200';
    }
  };

  return (
    <>
      <Card className="border-none shadow-lg">
        <CardHeader className="border-b border-gray-200">
          <div className="flex items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <Key className="w-5 h-5 text-blue-600" />
              API Subscribers & Keys
            </CardTitle>
            <Button
              onClick={() => setCreateModalOpen(true)}
              className="bg-blue-600 hover:bg-blue-700"
            >
              <Plus className="w-4 h-4 mr-2" />
              Add Subscriber
            </Button>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-8 text-center">
              <Loader2 className="w-8 h-8 animate-spin mx-auto text-gray-400" />
            </div>
          ) : subscribers.length === 0 ? (
            <div className="p-8 text-center text-gray-500">
              <Key className="w-12 h-12 mx-auto mb-3 text-gray-300" />
              <p>No subscribers yet</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-gray-50 border-b border-gray-200">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Business
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Status
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Plan
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Usage
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Last Request
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {subscribers.map((client) => (
                    <tr key={client.id} className="hover:bg-gray-50">
                      <td className="px-6 py-4">
                        <div>
                          <p className="font-medium text-gray-900">{client.businessName}</p>
                          <p className="text-sm text-gray-500">{client.email}</p>
                          {client.contactName && (
                            <p className="text-xs text-gray-400">{client.contactName}</p>
                          )}
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <Badge className={getStatusColor(client.status)}>
                          {client.status}
                        </Badge>
                      </td>
                      <td className="px-6 py-4">
                        <Badge className={getPlanColor(client.plan)}>
                          {client.plan}
                        </Badge>
                      </td>
                      <td className="px-6 py-4">
                        <div className="text-sm">
                          <p className="text-gray-900">
                            {client.thisMonthRequests.toLocaleString()} / {client.monthlyRequestLimit.toLocaleString()}
                          </p>
                          <p className="text-xs text-gray-500">
                            Total: {client.totalRequests.toLocaleString()}
                          </p>
                        </div>
                      </td>
                      <td className="px-6 py-4 text-sm text-gray-500">
                        {client.lastRequestAt 
                          ? format(new Date(client.lastRequestAt), "MMM d, yyyy HH:mm")
                          : 'Never'}
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-2">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => regenerateMutation.mutate(client)}
                            disabled={regenerateMutation.isPending}
                            title="Regenerate API key"
                          >
                            <RefreshCw className="w-3 h-3" />
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => toggleStatusMutation.mutate({
                              client,
                              newStatus: client.status === 'active' ? 'suspended' : 'active'
                            })}
                            disabled={toggleStatusMutation.isPending}
                            title={client.status === 'active' ? 'Suspend' : 'Activate'}
                            className={client.status === 'active' ? 'text-red-600 hover:text-red-700' : 'text-green-600 hover:text-green-700'}
                          >
                            {client.status === 'active' ? <Ban className="w-3 h-3" /> : <CheckCircle className="w-3 h-3" />}
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Create Subscriber Modal */}
      <Dialog open={createModalOpen} onOpenChange={setCreateModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Add New Subscriber</DialogTitle>
            <DialogDescription>
              Create a new API subscriber and generate their API key
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div>
              <Label>Business Name *</Label>
              <Input
                value={formData.businessName}
                onChange={(e) => setFormData({...formData, businessName: e.target.value})}
                placeholder="Acme Corporation"
              />
            </div>
            <div>
              <Label>Email *</Label>
              <Input
                type="email"
                value={formData.email}
                onChange={(e) => setFormData({...formData, email: e.target.value})}
                placeholder="contact@acme.com"
              />
            </div>
            <div>
              <Label>Contact Name</Label>
              <Input
                value={formData.contactName}
                onChange={(e) => setFormData({...formData, contactName: e.target.value})}
                placeholder="John Smith"
              />
            </div>
            <div>
              <Label>Plan</Label>
              <Select value={formData.plan} onValueChange={(val) => setFormData({...formData, plan: val})}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="trial">Trial (30 days)</SelectItem>
                  <SelectItem value="standard">Standard</SelectItem>
                  <SelectItem value="premium">Premium</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Monthly Request Limit</Label>
              <Input
                type="number"
                value={formData.monthlyRequestLimit}
                onChange={(e) => setFormData({...formData, monthlyRequestLimit: parseInt(e.target.value)})}
              />
            </div>
            <div>
              <Label>Notes</Label>
              <Textarea
                value={formData.notes}
                onChange={(e) => setFormData({...formData, notes: e.target.value})}
                placeholder="Internal admin notes..."
                rows={3}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateModalOpen(false)}>
              Cancel
            </Button>
            <Button 
              onClick={handleCreate}
              disabled={createMutation.isPending}
              className="bg-blue-600 hover:bg-blue-700"
            >
              {createMutation.isPending ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Creating...
                </>
              ) : (
                'Create & Generate Key'
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* API Key Display Modal */}
      <Dialog open={keyModalOpen} onOpenChange={setKeyModalOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Shield className="w-5 h-5 text-amber-600" />
              API Key Generated
            </DialogTitle>
            <DialogDescription>
              <strong className="text-amber-600">⚠️ Important:</strong> This key will only be displayed once. 
              Please copy and store it securely. You cannot retrieve it later.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="p-4 bg-gray-900 rounded-lg">
              <code className="text-green-400 text-sm break-all font-mono">
                {generatedKey}
              </code>
            </div>
            <Button
              onClick={() => copyToClipboard(generatedKey)}
              className="w-full"
              variant="outline"
            >
              <Copy className="w-4 h-4 mr-2" />
              Copy to Clipboard
            </Button>
            <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg text-sm">
              <p className="font-medium text-blue-900 mb-1">Usage Instructions:</p>
              <p className="text-blue-800 text-xs">
                Include this key in API requests using either:<br/>
                • Header: <code className="bg-white px-1 rounded">Authorization: Bearer [KEY]</code><br/>
                • Header: <code className="bg-white px-1 rounded">X-API-Key: [KEY]</code>
              </p>
            </div>
          </div>
          <DialogFooter>
            <Button onClick={() => {
              setKeyModalOpen(false);
              setGeneratedKey('');
            }}>
              I've Saved the Key
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}