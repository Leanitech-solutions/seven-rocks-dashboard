import React, { useEffect, useState } from 'react';
import HelpTooltip from './HelpTooltip';
import { 
  Shield, Plus, Trash2, Mail, CheckCircle2, AlertCircle, HelpCircle, Save, Edit3, X, Briefcase, 
  ClipboardList, ClipboardCheck, Clock, Calendar, CheckSquare, UserCheck, AlertTriangle, ChevronRight, Filter
} from 'lucide-react';
import { useToast } from '../lib/useToast';
import { useDialog } from '../lib/useDialog';
import { formatId } from '../lib/formatId';
import { PolicyFAQ, StaffTask, StaffTaskPriority, StaffTaskStatus } from '../types';
import { TableSkeleton } from './Skeleton';

const ALL_DEPARTMENTS = [
  { key: 'operations', label: 'Operations' },
  { key: 'finance', label: 'Finance' },
  { key: 'housekeeping', label: 'Housekeeping' },
  { key: 'maintenance', label: 'Maintenance' },
  { key: 'addons', label: 'Add-ons' },
  { key: 'tenants', label: 'Tenants' },
  { key: 'notifications', label: 'Notifications' },
];

interface AdminUser {
  id: string;
  email: string;
  fullName: string;
  role: string;
  status: string;
  department: string[];
  createdAt: string;
}

interface AdminsViewProps {
  policies?: PolicyFAQ[];
  onUpdatePolicies?: (updatedPolicies: PolicyFAQ[]) => void;
  onAddActivity?: (type: 'tenant' | 'billing' | 'addon' | 'ticket' | 'notification', action: string, details: string) => void;
  staffTasks?: StaffTask[];
  onAddStaffTask?: (task: any) => Promise<any>;
  onUpdateStaffTask?: (id: string, updates: any) => Promise<any>;
  onDeleteStaffTask?: (id: string) => Promise<any>;
}

export default function AdminsView({ 
  onAddActivity,
  staffTasks = [],
  onAddStaffTask,
  onUpdateStaffTask,
  onDeleteStaffTask,
}: AdminsViewProps = {}) {
  const [admins, setAdmins] = useState<AdminUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentUserRole, setCurrentUserRole] = useState<string>('');
  const [currentUserId, setCurrentUserId] = useState<string>('');
  const [directoryTab, setDirectoryTab] = useState<'all' | 'staff' | 'admins'>('all');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteName, setInviteName] = useState('');
  const [inviteRole, setInviteRole] = useState<'admin' | 'operations' | 'finance' | 'staff'>('operations');
  const [inviteDepartment, setInviteDepartment] = useState<string[]>(['operations']);
  const [inviting, setInviting] = useState(false);
  const { showToast, ToastElement } = useToast();
  const { confirmDialog, DialogElement } = useDialog();

  // Department editing state
  const [editingDeptAdmin, setEditingDeptAdmin] = useState<AdminUser | null>(null);
  const [editingRoleValue, setEditingRoleValue] = useState<string>('admin');
  const [editingDeptValues, setEditingDeptValues] = useState<string[]>([]);
  const [savingDept, setSavingDept] = useState(false);

  // Staff Tasks assignment state
  const [localStaffTasks, setLocalStaffTasks] = useState<StaffTask[]>(staffTasks);
  const [filterStaffId, setFilterStaffId] = useState<string>('all');
  const [filterTaskStatus, setFilterTaskStatus] = useState<string>('all');
  const [filterTaskDepartment, setFilterTaskDepartment] = useState<string>('all');

  // Task assignment modal state
  const [showAssignTaskModal, setShowAssignTaskModal] = useState(false);
  const [taskAssignedToId, setTaskAssignedToId] = useState('');
  const [taskTitle, setTaskTitle] = useState('');
  const [taskDescription, setTaskDescription] = useState('');
  const [taskDepartment, setTaskDepartment] = useState('operations');
  const [taskPriority, setTaskPriority] = useState<StaffTaskPriority>('Medium');
  const [taskDueDate, setTaskDueDate] = useState('');
  const [taskRoomNumber, setTaskRoomNumber] = useState('');
  const [taskBuilding, setTaskBuilding] = useState('');
  const [taskNotes, setTaskNotes] = useState('');
  const [submittingTask, setSubmittingTask] = useState(false);

  useEffect(() => {
    if (staffTasks && staffTasks.length > 0) {
      setLocalStaffTasks(staffTasks);
    } else {
      fetch('/api/staff-tasks')
        .then(r => r.json())
        .then(data => {
          if (Array.isArray(data)) setLocalStaffTasks(data);
        })
        .catch(() => {});
    }
  }, [staffTasks]);

  const handleOpenAssignModal = (preselectedAdmin?: AdminUser) => {
    if (preselectedAdmin) {
      setTaskAssignedToId(preselectedAdmin.id);
    } else if (admins.length > 0) {
      const subAdmin = admins.find(a => a.role !== 'super_admin') || admins[0];
      setTaskAssignedToId(subAdmin.id);
    }
    const d = new Date();
    d.setDate(d.getDate() + 2);
    setTaskDueDate(d.toISOString().split('T')[0]);
    setTaskTitle('');
    setTaskDescription('');
    setTaskDepartment('operations');
    setTaskPriority('Medium');
    setTaskRoomNumber('');
    setTaskBuilding('');
    setTaskNotes('');
    setShowAssignTaskModal(true);
  };

  const handleAssignTaskSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskTitle.trim() || !taskAssignedToId) {
      showToast('Please provide a task title and select a staff member.', 'error');
      return;
    }
    setSubmittingTask(true);
    try {
      const targetAdmin = admins.find(a => a.id === taskAssignedToId);
      const payload = {
        title: taskTitle.trim(),
        description: taskDescription.trim(),
        department: taskDepartment,
        priority: taskPriority,
        status: 'Pending',
        assignedToId: taskAssignedToId,
        assignedToName: targetAdmin?.fullName || 'Assigned Staff',
        assignedToEmail: targetAdmin?.email || '',
        dueDate: taskDueDate || null,
        roomNumber: taskRoomNumber.trim() || null,
        building: taskBuilding.trim() || null,
        notes: taskNotes.trim() || null,
      };

      let created: StaffTask | null = null;
      if (onAddStaffTask) {
        created = await onAddStaffTask(payload);
      } else {
        const res = await fetch('/api/staff-tasks', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        if (res.ok) created = await res.json();
      }

      if (created) {
        setLocalStaffTasks(prev => [created!, ...prev.filter(t => t.id !== created!.id)]);
        showToast(`Task assigned to ${targetAdmin?.fullName || 'staff'} successfully!`, 'success');
        if (onAddActivity) {
          onAddActivity('tenant', 'Assigned Staff Task', `Superadmin assigned task "${taskTitle.trim()}" to ${targetAdmin?.fullName} (${taskDepartment}).`);
        }
        setShowAssignTaskModal(false);
      } else {
        showToast('Failed to assign task.', 'error');
      }
    } catch (err) {
      showToast('Network error assigning task.', 'error');
    } finally {
      setSubmittingTask(false);
    }
  };

  const handleStatusChange = async (taskId: string, newStatus: StaffTaskStatus) => {
    try {
      if (onUpdateStaffTask) {
        await onUpdateStaffTask(taskId, { status: newStatus });
      } else {
        await fetch(`/api/staff-tasks/${taskId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: newStatus }),
        });
      }
      setLocalStaffTasks(prev => prev.map(t => t.id === taskId ? { ...t, status: newStatus } : t));
      showToast(`Task status updated to ${newStatus}.`, 'success');
    } catch (err) {
      showToast('Failed to update task status.', 'error');
    }
  };

  const handleDeleteTask = async (taskId: string, title: string) => {
    const isConfirmed = await confirmDialog("Delete Task", `Are you sure you want to delete task "${title}"?`);
    if (!isConfirmed) return;
    try {
      if (onDeleteStaffTask) {
        await onDeleteStaffTask(taskId);
      } else {
        await fetch(`/api/staff-tasks/${taskId}`, { method: 'DELETE' });
      }
      setLocalStaffTasks(prev => prev.filter(t => t.id !== taskId));
      showToast('Task removed.', 'success');
    } catch (err) {
      showToast('Failed to delete task.', 'error');
    }
  };

  const filteredStaffTasks = localStaffTasks.filter(task => {
    if (filterStaffId !== 'all' && task.assignedToId !== filterStaffId) return false;
    if (filterTaskStatus !== 'all' && task.status !== filterTaskStatus) return false;
    if (filterTaskDepartment !== 'all' && task.department?.toLowerCase() !== filterTaskDepartment.toLowerCase()) return false;
    return true;
  });

  const handleEditDepartment = (admin: AdminUser) => {
    setEditingDeptAdmin(admin);
    setEditingRoleValue(admin.role || 'admin');
    setEditingDeptValues(Array.isArray(admin.department) ? [...admin.department] : []);
  };

  const handleSaveDepartment = async () => {
    if (!editingDeptAdmin) return;
    setSavingDept(true);
    try {
      const res = await fetch(`/api/admins/${editingDeptAdmin.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          department: editingDeptValues,
          role: editingRoleValue,
        }),
      });
      if (res.ok) {
        const updated = await res.json();
        setAdmins(prev => prev.map(a => a.id === editingDeptAdmin.id ? { 
          ...a, 
          department: updated.department || editingDeptValues,
          role: updated.role || editingRoleValue,
        } : a));
        showToast('Staff role & department access updated successfully!', 'success');
        setEditingDeptAdmin(null);
      } else {
        const data = await res.json();
        showToast(data.error || 'Failed to update department', 'error');
      }
    } catch (err) {
      showToast('Network error updating department', 'error');
    } finally {
      setSavingDept(false);
    }
  };

  const fetchAdmins = async () => {
    try {
      const res = await fetch('/api/admins');
      if (res.ok) {
        setAdmins(await res.json());
      }
    } catch (err) {
      showToast('Failed to load admins', 'error');
    } finally {
      setLoading(false);
    }
  };

  const fetchMe = async () => {
    try {
      const res = await fetch('/api/me');
      if (res.ok) {
        const data = await res.json();
        setCurrentUserRole(data.user.role);
        setCurrentUserId(data.user.id);
      }
    } catch (err) {
      console.error('Failed to get current user info');
    }
  };

  useEffect(() => {
    fetchMe().then(fetchAdmins);
  }, []);

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteEmail) return;
    setInviting(true);
    try {
      const res = await fetch('/api/admins/invite', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          email: inviteEmail, 
          department: inviteDepartment,
          role: inviteRole,
          fullName: inviteName.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        if (data.emailSent === false) {
          showToast(data.message || 'Team account created, but invitation email failed to send. Verify SMTP settings.', 'warning');
        } else {
          showToast('Invitation sent successfully!', 'success');
        }
        setInviteEmail('');
        setInviteName('');
        setInviteRole('operations');
        setInviteDepartment(['operations']);
        fetchAdmins();
      } else {
        showToast(data.error || 'Failed to send invite', 'error');
      }
    } catch (err) {
      showToast('Network error sending invite', 'error');
    } finally {
      setInviting(false);
    }
  };

  const handleDelete = async (id: string) => {
    const isConfirmed = await confirmDialog("Revoke Access", "Are you sure you want to revoke access for this admin?");
    if (!isConfirmed) return;
    try {
      const res = await fetch(`/api/admins/${id}`, { method: 'DELETE' });
      if (res.ok) {
        showToast('Admin access revoked', 'success');
        setAdmins(admins.filter(a => a.id !== id));
      } else {
        const data = await res.json();
        showToast(data.error || 'Failed to revoke admin', 'error');
      }
    } catch (err) {
      showToast('Network error revoking admin', 'error');
    }
  };

  const getTaskPriorityBadge = (p: StaffTaskPriority) => {
    switch (p) {
      case 'Urgent':
        return 'bg-red-50 text-red-700 border-red-200';
      case 'High':
        return 'bg-amber-50 text-amber-700 border-amber-200';
      case 'Medium':
        return 'bg-blue-50 text-blue-700 border-blue-200';
      case 'Low':
      default:
        return 'bg-brand-surface text-brand-secondary border-brand-border';
    }
  };

  const getTaskStatusBadge = (s: StaffTaskStatus) => {
    switch (s) {
      case 'Completed':
        return 'bg-emerald-50 text-emerald-700 border-emerald-200';
      case 'In Progress':
        return 'bg-blue-50 text-blue-700 border-blue-200';
      case 'Cancelled':
        return 'bg-rose-50 text-rose-700 border-rose-200';
      case 'Pending':
      default:
        return 'bg-amber-50 text-amber-800 border-amber-200';
    }
  };

  return (
    <div className="space-y-6">
      {ToastElement}
      <DialogElement />
      <div className="flex justify-between items-start">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-2xl font-bold font-serif text-brand-dark">Staff & Admins</h2>
            <HelpTooltip
              title="Staff Roles, Departments & Tasks"
              description="Manage team members across Super Admin, Operations, Finance, Custom Admin, and Staff tiers. Super Admins can invite staff and assign tasks."
              docId="staff-admins"
              context="staff"
            />
          </div>
          <p className="text-sm text-brand-secondary mt-1">Manage sub-admins, departments, and assign operational tasks.</p>
        </div>
        {currentUserRole === 'super_admin' && (
          <button
            type="button"
            onClick={() => handleOpenAssignModal()}
            className="px-4 py-2 bg-brand-primary hover:bg-[#4E4E37] text-white text-xs font-bold rounded-xl transition-all shadow-sm flex items-center space-x-1.5 cursor-pointer"
          >
            <ClipboardList className="h-4 w-4" />
            <span>Assign Task to Staff</span>
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-4">
          {loading ? (
            <TableSkeleton rows={4} cols={5} />
          ) : (
            <div className="bg-white rounded-2xl border border-brand-border overflow-hidden shadow-xs">
              <div className="px-6 py-3.5 border-b border-brand-border bg-brand-surface/40 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  {([
                    { id: 'all', label: `All Team (${admins.length})` },
                    { id: 'staff', label: `Staff (${admins.filter(a => a.role === 'staff' || a.role === 'operations').length})` },
                    { id: 'admins', label: `Admins & Finance (${admins.filter(a => a.role === 'super_admin' || a.role === 'admin' || a.role === 'finance').length})` },
                  ] as const).map(tab => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setDirectoryTab(tab.id)}
                      className={`px-3 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                        directoryTab === tab.id
                          ? 'bg-brand-primary text-white'
                          : 'bg-white border border-brand-border text-brand-secondary hover:text-brand-dark'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm min-w-[700px]">
                <thead className="bg-brand-surface text-brand-secondary text-xs uppercase tracking-wider">
                  <tr>
                    <th className="px-6 py-4 font-medium">User</th>
                    <th className="px-6 py-4 font-medium">Role</th>
                    <th className="px-6 py-4 font-medium">Department</th>
                    <th className="px-6 py-4 font-medium">Status</th>
                    <th className="px-6 py-4 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-brand-border">
                  {admins
                    .filter(admin => {
                      if (directoryTab === 'staff') return admin.role === 'staff' || admin.role === 'operations';
                      if (directoryTab === 'admins') return admin.role === 'super_admin' || admin.role === 'admin' || admin.role === 'finance';
                      return true;
                    })
                    .map(admin => (
                    <tr key={admin.id} className="hover:bg-brand-bg/50 transition-colors">
                      <td className="px-6 py-4">
                        <div className="flex items-center">
                          <div className="h-8 w-8 rounded-full bg-brand-primary text-white flex items-center justify-center font-bold text-xs mr-3">
                            {admin.fullName.charAt(0)}
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <p className="font-semibold text-brand-dark">{admin.fullName}</p>
                              {(() => {
                                const count = localStaffTasks.filter(t => t.assignedToId === admin.id && t.status !== 'Completed').length;
                                return count > 0 ? (
                                  <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
                                    {count} {count === 1 ? 'task' : 'tasks'}
                                  </span>
                                ) : null;
                              })()}
                            </div>
                            <p className="text-xs text-brand-secondary">{admin.email}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border ${
                          admin.role === 'super_admin' 
                            ? 'bg-amber-100 text-amber-800 border-amber-200' 
                            : admin.role === 'operations'
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            : admin.role === 'finance'
                            ? 'bg-indigo-50 text-indigo-800 border-indigo-200'
                            : admin.role === 'staff'
                            ? 'bg-sky-50 text-sky-800 border-sky-200'
                            : 'bg-brand-surface text-brand-primary border-brand-border'
                        }`}>
                          {admin.role === 'super_admin' 
                            ? 'Super Admin' 
                            : admin.role === 'operations'
                            ? 'Operations Admin'
                            : admin.role === 'finance'
                            ? 'Finance Admin'
                            : admin.role === 'staff'
                            ? 'Staff Member'
                            : 'Department Admin'}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        {admin.role === 'super_admin' ? (
                          <span className="text-[10px] font-bold text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-0.5 rounded-full">All Access</span>
                        ) : admin.role === 'staff' ? (
                          <div className="flex flex-wrap gap-1">
                            <span className="text-[10px] font-bold text-sky-800 bg-sky-50 border border-sky-200 px-2.5 py-0.5 rounded-full">
                              Field Staff (Tasks, Housekeeping, Add-ons)
                            </span>
                            {admin.department?.map(dept => (
                              <span key={dept} className="text-[10px] font-bold px-2 py-0.5 rounded-full capitalize border bg-brand-surface text-brand-primary border-brand-border">
                                {dept}
                              </span>
                            ))}
                          </div>
                        ) : admin.role === 'operations' ? (
                          <div className="flex flex-wrap gap-1">
                            <span className="text-[10px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full">
                              Operations (All except financing)
                            </span>
                            {admin.department?.filter(d => d !== 'operations').map(dept => (
                              <span key={dept} className={`text-[10px] font-bold px-2 py-0.5 rounded-full capitalize border ${
                                dept === 'finance' ? 'bg-indigo-50 text-indigo-800 border-indigo-200' : 'bg-brand-surface text-brand-primary border-brand-border'
                              }`}>{dept}</span>
                            ))}
                          </div>
                        ) : admin.role === 'finance' || (admin.department && admin.department.includes('finance')) ? (
                          <div className="flex flex-wrap gap-1">
                            <span className="text-[10px] font-bold text-indigo-800 bg-indigo-50 border border-indigo-200 px-2.5 py-0.5 rounded-full">
                              Finance (Billing &amp; Invoices)
                            </span>
                            {admin.department?.filter(d => d !== 'finance').map(dept => (
                              <span key={dept} className="text-[10px] font-bold px-2 py-0.5 rounded-full capitalize border bg-brand-surface text-brand-primary border-brand-border">
                                {dept}
                              </span>
                            ))}
                          </div>
                        ) : (admin.department && admin.department.length > 0) ? (
                          <div className="flex flex-wrap gap-1">
                            {admin.department.map(dept => (
                              <span key={dept} className={`text-[10px] font-bold px-2 py-0.5 rounded-full capitalize border ${
                                dept === 'finance' ? 'bg-indigo-50 text-indigo-800 border-indigo-200' : 'bg-brand-surface text-brand-primary border-brand-border'
                              }`}>{dept}</span>
                            ))}
                          </div>
                        ) : (
                          <span className="text-[10px] font-medium text-brand-stone italic">None assigned</span>
                        )}
                      </td>
                      <td className="px-6 py-4">
                        {admin.status === 'active' ? (
                          <span className="flex items-center text-xs text-emerald-600 font-medium">
                            <CheckCircle2 className="h-3 w-3 mr-1" /> Active
                          </span>
                        ) : (
                          <span className="flex items-center text-xs text-amber-600 font-medium">
                            <AlertCircle className="h-3 w-3 mr-1" /> Pending
                          </span>
                        )}
                      </td>
                      <td className="px-6 py-4 text-right">
                        {currentUserRole === 'super_admin' && (
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleOpenAssignModal(admin)}
                              className="px-2.5 py-1 bg-blue-50 text-blue-700 hover:bg-blue-100 border border-blue-200 rounded-lg text-xs font-bold transition-colors cursor-pointer flex items-center gap-1"
                              title={`Assign Task to ${admin.fullName}`}
                            >
                              <ClipboardList className="h-3.5 w-3.5" />
                              <span className="hidden sm:inline">Assign Task</span>
                            </button>
                            {admin.id !== currentUserId && admin.role !== 'super_admin' && (
                              <button
                                onClick={() => handleEditDepartment(admin)}
                                className="text-brand-primary hover:text-brand-dark p-1 rounded transition-colors"
                                title="Edit Department"
                              >
                                <Briefcase className="h-4 w-4" />
                              </button>
                            )}
                            {admin.id !== currentUserId && admin.role !== 'super_admin' && (
                              <button
                                onClick={() => handleDelete(admin.id)}
                                className="text-rose-500 hover:text-rose-700 p-1 rounded transition-colors"
                                title="Revoke Access"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>
            </div>
          )}
        </div>

        <div>
          <div className="bg-white rounded-2xl border border-brand-border p-6 sticky top-6">
            <div className="flex items-center space-x-3 mb-6">
              <div className="h-10 w-10 bg-brand-surface text-brand-primary rounded-xl flex items-center justify-center">
                <Shield className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-bold text-brand-dark">Invite Admin</h3>
                <p className="text-xs text-brand-secondary">Send dashboard access</p>
              </div>
            </div>

            {currentUserRole === 'super_admin' ? (
              <form onSubmit={handleInvite} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-brand-stone uppercase tracking-wider mb-2">Staff Member Name</label>
                  <input
                    type="text"
                    value={inviteName}
                    onChange={(e) => setInviteName(e.target.value)}
                    placeholder="e.g. Sarah Connor"
                    className="w-full px-3 py-2 border border-brand-border rounded-xl text-sm focus:outline-none focus:border-brand-primary transition-colors"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-brand-stone uppercase tracking-wider mb-2">Email Address</label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-2.5 h-4 w-4 text-brand-stone" />
                    <input
                      type="email"
                      required
                      value={inviteEmail}
                      onChange={(e) => setInviteEmail(e.target.value)}
                      placeholder="admin@sevenrocks.com"
                      className="w-full pl-9 pr-4 py-2 border border-brand-border rounded-xl text-sm focus:outline-none focus:border-brand-primary transition-colors"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-brand-stone uppercase tracking-wider mb-2">Role / Access Level</label>
                  <select
                    value={inviteRole}
                    onChange={(e) => {
                      const r = e.target.value as 'admin' | 'operations' | 'finance' | 'staff';
                      setInviteRole(r);
                      if (r === 'operations') {
                        setInviteDepartment(['operations']);
                      } else if (r === 'finance') {
                        setInviteDepartment(['finance']);
                      } else if (r === 'staff') {
                        setInviteDepartment(['housekeeping', 'maintenance']);
                      } else {
                        setInviteDepartment([]);
                      }
                    }}
                    className="w-full px-3 py-2 border border-brand-border rounded-xl text-xs font-semibold focus:outline-none focus:border-brand-primary transition-colors bg-white cursor-pointer"
                  >
                    <option value="operations">Operations Admin (All except financing)</option>
                    <option value="finance">Finance Admin (Billing & Invoices)</option>
                    <option value="admin">Department Admin (Custom departments)</option>
                    <option value="staff">Staff Member (Housekeeping, Maintenance, Add-ons)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-brand-stone uppercase tracking-wider mb-2">Department Access</label>
                  <div className="space-y-2">
                    {ALL_DEPARTMENTS.map(dept => (
                      <label key={dept.key} className="flex items-start gap-2 text-xs font-medium text-brand-dark cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={inviteDepartment.includes(dept.key)}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setInviteDepartment(prev => [...prev, dept.key]);
                            } else {
                              setInviteDepartment(prev => prev.filter(d => d !== dept.key));
                            }
                          }}
                          className="rounded border-brand-border text-brand-primary focus:ring-brand-primary h-3.5 w-3.5 accent-[#5C5C3D] mt-0.5"
                        />
                        <div>
                          <span className="font-semibold">{dept.label}</span>
                          {dept.key === 'operations' && (
                            <span className="ml-1 text-[10px] text-emerald-700 font-bold">(All except financing)</span>
                          )}
                          {dept.key === 'finance' && (
                            <span className="ml-1 text-[10px] text-indigo-700 font-bold">(Billing & Invoices)</span>
                          )}
                        </div>
                      </label>
                    ))}
                  </div>
                  <p className="text-[10px] text-brand-stone mt-2">Operations grants full operational authority across sections while restricting finance.</p>
                </div>
                <button
                  type="submit"
                  disabled={inviting || !inviteEmail}
                  className="w-full bg-brand-primary hover:bg-brand-dark text-white py-2 rounded-xl text-sm font-bold flex items-center justify-center transition-colors disabled:opacity-50"
                >
                  {inviting ? 'Sending...' : (
                    <>
                      <Plus className="h-4 w-4 mr-2" /> Invite Sub-Admin
                    </>
                  )}
                </button>
              </form>
            ) : (
              <div className="text-sm text-brand-secondary p-4 bg-brand-surface rounded-xl text-center">
                Only super admins can invite new team members.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ─── Assigned Staff Tasks Section ─── */}
      <div className="bg-white rounded-2xl border border-brand-border p-6 shadow-xs space-y-5 animate-fade-in">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-brand-border pb-4">
          <div className="flex items-center space-x-3">
            <div className="h-10 w-10 rounded-xl bg-blue-50 text-blue-700 border border-blue-200 flex items-center justify-center shrink-0">
              <ClipboardCheck className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-bold text-brand-dark text-base font-serif">Staff Tasks & Operations Delegations</h3>
                <span className="text-xs font-mono font-bold px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
                  {filteredStaffTasks.length} {filteredStaffTasks.length === 1 ? 'task' : 'tasks'}
                </span>
              </div>
              <p className="text-xs text-brand-secondary">Superadmin operational task assignments, duty queues, and staff tracking</p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            {/* Filter by Staff */}
            <div className="flex items-center gap-1.5 bg-brand-surface border border-brand-border rounded-xl px-2.5 py-1.5">
              <UserCheck className="h-3.5 w-3.5 text-brand-stone" />
              <select
                value={filterStaffId}
                onChange={e => setFilterStaffId(e.target.value)}
                className="bg-transparent text-xs font-bold text-brand-dark focus:outline-none"
              >
                <option value="all">All Staff Members</option>
                {admins.map(a => (
                  <option key={a.id} value={a.id}>{a.fullName}</option>
                ))}
              </select>
            </div>

            {/* Filter by Status */}
            <div className="flex items-center gap-1.5 bg-brand-surface border border-brand-border rounded-xl px-2.5 py-1.5">
              <Filter className="h-3.5 w-3.5 text-brand-stone" />
              <select
                value={filterTaskStatus}
                onChange={e => setFilterTaskStatus(e.target.value)}
                className="bg-transparent text-xs font-bold text-brand-dark focus:outline-none"
              >
                <option value="all">All Statuses</option>
                <option value="Pending">Pending</option>
                <option value="In Progress">In Progress</option>
                <option value="Completed">Completed</option>
                <option value="Cancelled">Cancelled</option>
              </select>
            </div>

            {/* Filter by Department */}
            <select
              value={filterTaskDepartment}
              onChange={e => setFilterTaskDepartment(e.target.value)}
              className="bg-brand-surface border border-brand-border rounded-xl px-2.5 py-1.5 text-xs font-bold text-brand-dark focus:outline-none capitalize"
            >
              <option value="all">All Departments</option>
              {ALL_DEPARTMENTS.map(d => (
                <option key={d.key} value={d.key}>{d.label}</option>
              ))}
              <option value="general">General</option>
            </select>

            {currentUserRole === 'super_admin' && (
              <button
                type="button"
                onClick={() => handleOpenAssignModal()}
                className="px-3.5 py-1.5 bg-brand-primary hover:bg-[#4E4E37] text-white text-xs font-bold rounded-xl transition-all shadow-sm flex items-center space-x-1.5 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Assign Task</span>
              </button>
            )}
          </div>
        </div>

        {/* Task Cards Grid */}
        {filteredStaffTasks.length === 0 ? (
          <div className="py-12 text-center space-y-3 bg-brand-surface/40 rounded-2xl border border-dashed border-brand-border">
            <ClipboardList className="h-8 w-8 text-brand-stone mx-auto" />
            <p className="text-xs font-bold text-brand-dark font-serif">No assigned tasks match your filters</p>
            <p className="text-[11px] text-brand-secondary">Click "Assign Task" above to delegate a task to a staff member.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredStaffTasks.map((task) => (
              <div
                key={task.id}
                className="p-4 bg-brand-surface/30 hover:bg-brand-surface/70 rounded-2xl border border-brand-border flex flex-col justify-between space-y-3 transition-colors shadow-2xs"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-[9px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-brand-surface text-brand-primary border border-brand-border">
                      {task.department || 'Operations'}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <span className={`text-[9px] font-bold px-2 py-0.5 rounded-full border uppercase tracking-wider ${getTaskPriorityBadge(task.priority)}`}>
                        {task.priority}
                      </span>
                      {currentUserRole === 'super_admin' && (
                        <button
                          type="button"
                          onClick={() => handleDeleteTask(task.id, task.title)}
                          className="text-brand-stone hover:text-rose-600 p-1 rounded transition-colors cursor-pointer"
                          title="Delete Task"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div>
                    <h5 className="font-bold text-brand-dark text-xs font-serif leading-snug">{task.title}</h5>
                    {task.description && (
                      <p className="text-[11px] text-brand-secondary mt-1 line-clamp-2 leading-relaxed">
                        {task.description}
                      </p>
                    )}
                  </div>

                  {(task.roomNumber || task.building || task.dueDate) && (
                    <div className="flex flex-wrap gap-2 text-[10px] text-brand-stone pt-1">
                      {task.dueDate && (
                        <span className="flex items-center gap-1 font-medium bg-white px-2 py-0.5 rounded border border-brand-border">
                          <Calendar className="h-3 w-3 text-brand-primary" />
                          <span>Due: {task.dueDate}</span>
                        </span>
                      )}
                      {(task.roomNumber || task.building) && (
                        <span className="flex items-center gap-1 font-medium bg-white px-2 py-0.5 rounded border border-brand-border">
                          <span>📍 {task.roomNumber ? `Suite ${task.roomNumber}` : ''} {task.building ? `(${task.building})` : ''}</span>
                        </span>
                      )}
                    </div>
                  )}
                </div>

                <div className="pt-2.5 border-t border-brand-border flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <div className="h-6 w-6 rounded-full bg-brand-primary text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                      {task.assignedToName?.charAt(0) || 'S'}
                    </div>
                    <div className="min-w-0">
                      <p className="text-[11px] font-bold text-brand-dark truncate">{task.assignedToName || 'Unassigned'}</p>
                      <p className="text-[9px] text-brand-stone truncate">{task.assignedToEmail || 'Staff Member'}</p>
                    </div>
                  </div>

                  <select
                    value={task.status}
                    onChange={(e) => handleStatusChange(task.id, e.target.value as StaffTaskStatus)}
                    className={`text-[10px] font-extrabold px-2 py-1 rounded-lg border focus:outline-none cursor-pointer transition-colors ${getTaskStatusBadge(task.status)}`}
                  >
                    <option value="Pending">Pending</option>
                    <option value="In Progress">In Progress</option>
                    <option value="Completed">Completed</option>
                    <option value="Cancelled">Cancelled</option>
                  </select>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Edit Department Modal */}
      {editingDeptAdmin && (
        <div className="fixed inset-0 bg-slate-950/60 flex items-center justify-center p-4 z-50 backdrop-blur-xs animate-fade-in">
          <div className="bg-white rounded-2xl border border-brand-border max-w-sm w-full p-6 space-y-6 shadow-2xl animate-scale-up">
            <div className="flex justify-between items-start">
              <div>
                <h3 className="font-bold text-brand-dark text-base font-serif">Edit Department Access</h3>
                <p className="text-xs text-brand-stone mt-1">{editingDeptAdmin.fullName} &middot; {editingDeptAdmin.email}</p>
              </div>
              <button onClick={() => setEditingDeptAdmin(null)} className="text-brand-stone hover:text-brand-dark cursor-pointer">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-1.5">
              <label className="block text-[10px] font-bold text-brand-stone uppercase tracking-wider">Role / Access Level</label>
              <select
                value={editingRoleValue}
                onChange={(e) => {
                  const r = e.target.value;
                  setEditingRoleValue(r);
                  if (r === 'operations') {
                    setEditingDeptValues(['operations']);
                  } else if (r === 'finance') {
                    setEditingDeptValues(['finance']);
                  } else if (r === 'staff') {
                    setEditingDeptValues(['housekeeping', 'maintenance']);
                  }
                }}
                className="w-full px-3 py-2 border border-brand-border rounded-xl text-xs font-semibold focus:outline-none focus:border-brand-primary transition-colors bg-white cursor-pointer"
              >
                <option value="operations">Operations Admin (All except financing)</option>
                <option value="finance">Finance Admin (Billing & Invoices)</option>
                <option value="admin">Department Admin (Custom departments)</option>
                <option value="staff">Staff Member (Housekeeping, Maintenance, Add-ons)</option>
              </select>
            </div>

            <div className="space-y-2">
              <label className="block text-[10px] font-bold text-brand-stone uppercase tracking-wider">Department Access</label>
              {ALL_DEPARTMENTS.map(dept => (
                <label key={dept.key} className="flex items-center gap-2.5 text-xs font-medium text-brand-dark cursor-pointer select-none p-1.5 rounded-lg hover:bg-brand-surface transition-colors">
                  <input
                    type="checkbox"
                    checked={editingDeptValues.includes(dept.key)}
                    onChange={(e) => {
                      if (e.target.checked) {
                        setEditingDeptValues(prev => [...prev, dept.key]);
                      } else {
                        setEditingDeptValues(prev => prev.filter(d => d !== dept.key));
                      }
                    }}
                    className="rounded border-brand-border text-brand-primary focus:ring-brand-primary h-4 w-4 accent-[#5C5C3D]"
                  />
                  <span>
                    <strong className="text-brand-dark">{dept.label}</strong>
                    {dept.key === 'operations' && <span className="ml-1 text-[10px] text-emerald-700 font-bold">(All except financing)</span>}
                    {dept.key === 'finance' && <span className="ml-1 text-[10px] text-indigo-700 font-bold">(Billing & Invoices)</span>}
                  </span>
                </label>
              ))}
            </div>
            <div className="flex space-x-3 pt-2">
              <button
                onClick={() => setEditingDeptAdmin(null)}
                className="flex-1 py-2.5 bg-brand-surface hover:bg-brand-bg border border-brand-border text-brand-secondary rounded-xl text-xs font-bold transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveDepartment}
                disabled={savingDept}
                className="flex-1 py-2.5 bg-brand-primary hover:bg-[#4E4E37] text-white rounded-xl text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
              >
                {savingDept ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Assign Task to Staff Modal */}
      {showAssignTaskModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-brand-dark/40 backdrop-blur-xs animate-fade-in">
          <div className="bg-white rounded-3xl border border-brand-border p-6 max-w-lg w-full shadow-2xl space-y-4 animate-scale-up max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center border-b border-brand-border pb-3">
              <div className="flex items-center space-x-2.5">
                <div className="p-2 bg-blue-50 text-blue-700 rounded-xl border border-blue-200">
                  <ClipboardList className="h-5 w-5" />
                </div>
                <div>
                  <h4 className="font-bold text-brand-dark text-base font-serif">Assign Task to Staff</h4>
                  <p className="text-xs text-brand-secondary">Superadmin operational task delegation</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowAssignTaskModal(false)}
                className="text-brand-stone hover:text-brand-dark p-1 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleAssignTaskSubmit} className="space-y-4 text-xs">
              {/* Staff Member Selector */}
              <div className="space-y-1.5">
                <label className="block font-bold text-brand-stone uppercase tracking-wider text-[10px]">
                  Assign To Staff Member *
                </label>
                <select
                  required
                  value={taskAssignedToId}
                  onChange={e => setTaskAssignedToId(e.target.value)}
                  className="w-full bg-brand-surface border border-brand-border rounded-xl px-3 py-2.5 font-bold text-brand-dark focus:outline-none focus:ring-1 focus:ring-brand-primary"
                >
                  <option value="" disabled>Select Staff Member</option>
                  {admins.map(admin => (
                    <option key={admin.id} value={admin.id}>
                      {admin.fullName} ({admin.email}) — {admin.role === 'super_admin' ? 'Super Admin' : 'Staff Admin'}
                    </option>
                  ))}
                </select>
              </div>

              {/* Task Title */}
              <div className="space-y-1.5">
                <label className="block font-bold text-brand-stone uppercase tracking-wider text-[10px]">
                  Task Title *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Inspect Room 204 electrical heater, Replace linen in Suite 102"
                  value={taskTitle}
                  onChange={e => setTaskTitle(e.target.value)}
                  className="w-full bg-brand-surface border border-brand-border rounded-xl px-3 py-2.5 font-medium text-brand-dark focus:outline-none focus:ring-1 focus:ring-brand-primary"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                {/* Department */}
                <div className="space-y-1.5">
                  <label className="block font-bold text-brand-stone uppercase tracking-wider text-[10px]">
                    Department
                  </label>
                  <select
                    value={taskDepartment}
                    onChange={e => setTaskDepartment(e.target.value)}
                    className="w-full bg-brand-surface border border-brand-border rounded-xl px-3 py-2 font-semibold text-brand-dark focus:outline-none focus:ring-1 focus:ring-brand-primary capitalize"
                  >
                    {ALL_DEPARTMENTS.map(dept => (
                      <option key={dept.key} value={dept.key}>{dept.label}</option>
                    ))}
                    <option value="general">General</option>
                  </select>
                </div>

                {/* Priority */}
                <div className="space-y-1.5">
                  <label className="block font-bold text-brand-stone uppercase tracking-wider text-[10px]">
                    Priority
                  </label>
                  <select
                    value={taskPriority}
                    onChange={e => setTaskPriority(e.target.value as StaffTaskPriority)}
                    className="w-full bg-brand-surface border border-brand-border rounded-xl px-3 py-2 font-semibold text-brand-dark focus:outline-none focus:ring-1 focus:ring-brand-primary"
                  >
                    <option value="Low">Low</option>
                    <option value="Medium">Medium</option>
                    <option value="High">High</option>
                    <option value="Urgent">Urgent (Immediate Attention)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                {/* Due Date */}
                <div className="space-y-1.5">
                  <label className="block font-bold text-brand-stone uppercase tracking-wider text-[10px]">
                    Target Completion Date
                  </label>
                  <input
                    type="date"
                    value={taskDueDate}
                    onChange={e => setTaskDueDate(e.target.value)}
                    className="w-full bg-brand-surface border border-brand-border rounded-xl px-3 py-2 font-medium text-brand-dark focus:outline-none focus:ring-1 focus:ring-brand-primary"
                  />
                </div>

                {/* Room / Suite */}
                <div className="space-y-1.5">
                  <label className="block font-bold text-brand-stone uppercase tracking-wider text-[10px]">
                    Room / Suite (Optional)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. 204, Suite A"
                    value={taskRoomNumber}
                    onChange={e => setTaskRoomNumber(e.target.value)}
                    className="w-full bg-brand-surface border border-brand-border rounded-xl px-3 py-2 font-medium text-brand-dark focus:outline-none focus:ring-1 focus:ring-brand-primary"
                  />
                </div>
              </div>

              {/* Detailed Description */}
              <div className="space-y-1.5">
                <label className="block font-bold text-brand-stone uppercase tracking-wider text-[10px]">
                  Task Description & Specific Instructions
                </label>
                <textarea
                  rows={3}
                  placeholder="Detail exact operational steps, resident requirements, or specific tools required..."
                  value={taskDescription}
                  onChange={e => setTaskDescription(e.target.value)}
                  className="w-full bg-brand-surface border border-brand-border rounded-xl px-3 py-2.5 font-medium text-brand-dark focus:outline-none focus:ring-1 focus:ring-brand-primary leading-relaxed resize-none"
                />
              </div>

              {/* Actions */}
              <div className="flex justify-end gap-3 pt-3 border-t border-brand-border">
                <button
                  type="button"
                  onClick={() => setShowAssignTaskModal(false)}
                  className="px-4 py-2 border border-brand-border text-brand-secondary bg-white hover:bg-brand-surface rounded-xl font-bold transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingTask}
                  className="px-5 py-2.5 bg-brand-primary hover:bg-[#4E4E37] text-white font-bold rounded-xl transition-all shadow-sm flex items-center space-x-1.5 cursor-pointer disabled:opacity-50"
                >
                  <UserCheck className="h-4 w-4" />
                  <span>{submittingTask ? 'Assigning...' : 'Assign Task to Staff'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
