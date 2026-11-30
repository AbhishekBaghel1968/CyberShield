/**
 * CyberShield Phase 5.4 — Admin Users Management Section
 *
 * Implements real user auditing via GET /api/admin/users:
 *  - Displays safe fields only: id, name, email, role, createdAt, scanCount.
 *  - Search by name or email with live filtering.
 *  - Role filter (All, user, admin).
 *  - Page limit selection (10, 20, 50, 100) and page navigation.
 *  - Read-only: does NOT allow user deletion or role modification.
 *  - Never exposes or requests password_hash.
 */

import { useState, useEffect, useCallback } from 'react';
import {
  Users,
  Search,
  Filter,
  UserCheck,
  Calendar,
  ScanSearch,
  ShieldAlert,
  RotateCcw,
} from 'lucide-react';
import { getAdminUsers } from '../../services/admin';
import { useAdminTheme } from './AdminThemeContext';
import {
  AdminCard,
  RoleBadge,
  AdminPagination,
  AdminLoadingSkeleton,
  AdminErrorState,
  AdminEmptyState,
} from './AdminCommon';

export default function AdminUsersSection({ searchParams, setSearchParams }) {
  const { isDark, textPrimary, textMuted, border, bgCard } = useAdminTheme();

  const [users, setUsers] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 20, total: 0, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Filters
  const [searchInput, setSearchInput] = useState('');
  const [activeSearch, setActiveSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');
  const [limit, setLimit] = useState(20);
  const [page, setPage] = useState(1);

  // Debounce search input (350ms)
  useEffect(() => {
    const timer = setTimeout(() => {
      const trimmed = searchInput.trim();
      if (trimmed !== activeSearch) {
        setActiveSearch(trimmed);
        setPage(1);
      }
    }, 350);
    return () => clearTimeout(timer);
  }, [searchInput, activeSearch]);

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await getAdminUsers({
        page,
        limit,
        search: activeSearch,
        role: roleFilter || undefined,
      });
      setUsers(response.data || []);
      setPagination(response.pagination || { page, limit, total: 0, totalPages: 1 });
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  }, [page, limit, activeSearch, roleFilter]);

  useEffect(() => {
    fetchUsers();
  }, [fetchUsers]);

  // Handle Search Form Submit (immediate)
  function handleSearchSubmit(e) {
    e.preventDefault();
    setPage(1);
    setActiveSearch(searchInput.trim());
  }

  function handleClearSearch() {
    setSearchInput('');
    setActiveSearch('');
    setPage(1);
  }

  function handleResetAllFilters() {
    setSearchInput('');
    setActiveSearch('');
    setRoleFilter('');
    setPage(1);
  }

  function handleViewUserScans(userId) {
    if (setSearchParams) {
      setSearchParams({ tab: 'scans', userId: String(userId) }, { replace: true });
    }
  }

  return (
    <div className="space-y-6">
      {/* Header and Controls */}
      <AdminCard>
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-4">
          {/* Search bar */}
          <form onSubmit={handleSearchSubmit} className="flex-1 flex items-center gap-2 max-w-lg">
            <div className="relative flex-1">
              <Search
                size={16}
                className={`absolute left-3 top-1/2 -translate-y-1/2 ${textMuted}`}
              />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search user by name or email..."
                className={`w-full pl-9 pr-3 py-2 rounded-lg text-xs border transition-colors focus:outline-none focus:ring-2 ${
                  isDark
                    ? 'bg-[#141619] border-[#2A2E35] text-[#F3F4F6] focus:border-[#72A894] focus:ring-[#72A894]/20'
                    : 'bg-[#FAF9F6] border-[#CBD0D8] text-[#1A202C] focus:border-[#1F5E4B] focus:ring-[#1F5E4B]/15'
                }`}
              />
            </div>
            <button
              type="submit"
              className="px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors shrink-0 bg-[#1F5E4B] hover:bg-[#17493A] text-white"
            >
              Search
            </button>
            {activeSearch && (
              <button
                type="button"
                onClick={handleClearSearch}
                className={`px-2.5 py-2 text-xs font-medium ${textMuted} hover:${textPrimary}`}
              >
                Clear
              </button>
            )}
          </form>

          {/* Filter options */}
          <div className="flex items-center gap-3 shrink-0 flex-wrap">
            {/* Role filter */}
            <div className="flex items-center gap-1.5 text-xs">
              <Filter size={14} className={textMuted} />
              <select
                value={roleFilter}
                onChange={(e) => {
                  setRoleFilter(e.target.value);
                  setPage(1);
                }}
                className={`rounded-lg px-2.5 py-2 text-xs border focus:outline-none ${
                  isDark
                    ? 'bg-[#141619] border-[#2A2E35] text-[#F3F4F6]'
                    : 'bg-white border-[#CBD0D8] text-[#1A202C]'
                }`}
              >
                <option value="">All Roles</option>
                <option value="user">Standard User</option>
                <option value="admin">Administrator</option>
              </select>
            </div>

            {/* Page Limit Selector */}
            <div className="flex items-center gap-1.5 text-xs">
              <span className={textMuted}>Per page:</span>
              <select
                value={limit}
                onChange={(e) => {
                  setLimit(Number(e.target.value));
                  setPage(1);
                }}
                className={`rounded-lg px-2 py-2 text-xs border focus:outline-none ${
                  isDark
                    ? 'bg-[#141619] border-[#2A2E35] text-[#F3F4F6]'
                    : 'bg-white border-[#CBD0D8] text-[#1A202C]'
                }`}
              >
                <option value="10">10</option>
                <option value="20">20</option>
                <option value="50">50</option>
                <option value="100">100</option>
              </select>
            </div>

            {/* Reload button */}
            <button
              type="button"
              onClick={fetchUsers}
              title="Refresh users list"
              className={`p-2 rounded-lg border transition-colors ${
                isDark
                  ? 'border-[#2A2E35] bg-[#1B1E23] text-[#CBD5E1] hover:bg-[#22262C]'
                  : 'border-[#CBD0D8] bg-white text-[#4A5568] hover:bg-[#F3F2EE]'
              }`}
            >
              <RotateCcw size={15} className={loading ? 'animate-spin' : ''} />
            </button>
          </div>
        </div>
      </AdminCard>

      {/* Error state */}
      {error && <AdminErrorState error={error} onRetry={fetchUsers} />}

      {/* Users Table */}
      <AdminCard header={`Registered Users (${pagination.total})`} titleIcon={Users}>
        {loading && users.length === 0 ? (
          <AdminLoadingSkeleton rows={5} />
        ) : users.length === 0 ? (
          <AdminEmptyState
            title="No users found"
            description={
              activeSearch || roleFilter
                ? 'No registered users match your search query or role filter.'
                : 'There are currently no registered users in the database.'
            }
            action={
              (activeSearch || roleFilter) && (
                <button
                  type="button"
                  onClick={() => {
                    handleClearSearch();
                    setRoleFilter('');
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                    isDark ? 'bg-slate-800 text-slate-200 hover:bg-slate-700' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  Reset Filters
                </button>
              )
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className={`border-b ${border} text-[11px] font-semibold uppercase tracking-wider ${textMuted}`}>
                  <th className="py-3 px-3">ID</th>
                  <th className="py-3 px-3">User Profile</th>
                  <th className="py-3 px-3">Email Address</th>
                  <th className="py-3 px-3">System Role</th>
                  <th className="py-3 px-3">Scans Performed</th>
                  <th className="py-3 px-3">Member Since</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-inherit">
                {users.map((user) => {
                  const initial = user.name ? user.name.charAt(0).toUpperCase() : '?';
                  return (
                    <tr
                      key={user.id}
                      className={`transition-colors ${
                        isDark ? 'hover:bg-[#22262C]/60' : 'hover:bg-[#FAF9F6]'
                      }`}
                    >
                      {/* ID */}
                      <td className={`py-3.5 px-3 font-mono text-[11px] ${textMuted}`}>
                        #{user.id}
                      </td>

                      {/* Name / Avatar */}
                      <td className="py-3.5 px-3">
                        <div className="flex items-center gap-2.5">
                          <div
                            className={`h-7 w-7 rounded-md border flex items-center justify-center font-bold text-xs shrink-0 ${
                              user.role === 'admin'
                                ? isDark ? 'border-[#8C2828] bg-[#A62626]/20 text-[#E59292]' : 'border-[#EFC5C5] bg-[#FDF2F2] text-[#A62626]'
                                : isDark
                                ? 'border-[#2A2E35] bg-[#22262C] text-[#CBD5E1]'
                                : 'border-[#E2E4E9] bg-[#F3F2EE] text-[#1A202C]'
                            }`}
                          >
                            {initial}
                          </div>
                          <span className={`font-semibold ${textPrimary}`}>
                            {user.name}
                          </span>
                        </div>
                      </td>

                      {/* Email */}
                      <td className={`py-3.5 px-3 font-mono text-xs ${textMuted}`}>
                        {user.email}
                      </td>

                      {/* Role */}
                      <td className="py-3.5 px-3">
                        <RoleBadge role={user.role} />
                      </td>

                      {/* Scan count */}
                      <td className="py-3.5 px-3">
                        {user.scanCount > 0 ? (
                          <button
                            type="button"
                            onClick={() => handleViewUserScans(user.id)}
                            title={`View ${user.scanCount} scans by ${user.name}`}
                            className={`flex items-center gap-1.5 px-2 py-0.5 rounded-md transition-colors group cursor-pointer focus:outline-none focus:ring-1 focus:ring-[#1F5E4B] ${
                              isDark ? 'text-[#84B8A5] hover:bg-[#1F5E4B]/20' : 'text-[#1F5E4B] hover:bg-[#ECF4F1]'
                            }`}
                          >
                            <ScanSearch size={13} />
                            <span className="font-semibold text-xs underline decoration-dotted">
                              {user.scanCount} scans
                            </span>
                          </button>
                        ) : (
                          <div className={`flex items-center gap-1.5 ${textMuted}`}>
                            <ScanSearch size={13} />
                            <span>0</span>
                          </div>
                        )}
                      </td>

                      {/* Created At */}
                      <td className={`py-3.5 px-3 text-xs ${textMuted}`}>
                        {user.createdAt ? user.createdAt.split('T')[0] : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>

            {/* Pagination Controls */}
            <AdminPagination
              currentPage={pagination.page}
              totalPages={pagination.totalPages}
              totalItems={pagination.total}
              limit={pagination.limit}
              loading={loading}
              onPageChange={(newPage) => setPage(newPage)}
            />
          </div>
        )}
      </AdminCard>
    </div>
  );
}

