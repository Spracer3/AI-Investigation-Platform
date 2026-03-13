import React, { useState } from 'react';
import { Search, Github, Instagram, ExternalLink, ShieldCheck, Loader2, AlertCircle } from 'lucide-react';
import { generateUsernameCandidates } from '../../utils/usernameGenerator';
import { calculateConfidenceScore } from '../../utils/confidenceScorer';
import { checkInstagramProfile } from '../../api/matcher';
import { toast } from 'react-toastify';

const IdentityMatcher = ({ caseId }) => {
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    phone: ''
  });
  const [isLoading, setIsLoading] = useState(false);
  const [results, setResults] = useState([]);
  const [searchStatus, setSearchStatus] = useState('');

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleSearch = async (e) => {
    e.preventDefault();
    if (!formData.name && !formData.email && !formData.phone) {
      toast.warning("Please enter at least one piece of information.");
      return;
    }

    setIsLoading(true);
    setResults([]);
    setSearchStatus('Generating candidates...');

    try {
      // 1. Generate Candidates
      const candidates = generateUsernameCandidates(formData.name || formData.email || 'user');
      setSearchStatus(`Checking ${candidates.length} potential profiles...`);

      // 2. Check Existence & Score
      const matchResults = [];
      
      // We process candidates one by one to avoid overwhelming or triggering rate limits
      for (let i = 0; i < candidates.length; i++) {
        const username = candidates[i];
        setSearchStatus(`Verifying ${username} (${i+1}/${candidates.length})...`);
        
        const check = await checkInstagramProfile(username);
        
        if (check.exists === true || check.exists === 'unknown') {
          const { score, signals } = calculateConfidenceScore(username, formData);
          matchResults.push({
            username,
            score,
            signals,
            exists: check.exists,
            url: `https://www.instagram.com/${username}/`
          });
        }
      }

      // 3. Sort by score
      const sortedResults = matchResults.sort((a, b) => b.score - a.score);
      setResults(sortedResults);
      
      if (sortedResults.length === 0) {
        toast.info("No likely matches found.");
      } else {
        toast.success(`Found ${sortedResults.length} potential matches.`);
      }

    } catch (err) {
      console.error("Identity matching error:", err);
      toast.error("An error occurred during matching.");
    } finally {
      setIsLoading(false);
      setSearchStatus('');
    }
  };

  return (
    <div className="flex flex-col h-full bg-gray-50 overflow-hidden">
      {/* Header Section */}
      <div className="p-6 bg-white border-b border-gray-200 shadow-sm">
        <div className="flex items-center gap-2 mb-2">
          <div className="p-2 bg-indigo-100 rounded-lg">
             <ShieldCheck size={24} className="text-indigo-600" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-gray-900">Identity Matcher</h2>
            <p className="text-sm text-gray-500">Cross-reference identities with social media footprints</p>
          </div>
        </div>

        <form onSubmit={handleSearch} className="mt-6 grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
          <div className="space-y-1">
            <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Name</label>
            <input 
              name="name"
              value={formData.name}
              onChange={handleChange}
              placeholder="e.g. John Smith"
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Email</label>
            <input 
              name="email"
              value={formData.email}
              onChange={handleChange}
              placeholder="e.g. john@example.com"
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Phone (Last 4 digits min)</label>
            <input 
              name="phone"
              value={formData.phone}
              onChange={handleChange}
              placeholder="e.g. 555-0199"
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none"
            />
          </div>
          <button 
            type="submit"
            disabled={isLoading}
            className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-2 px-6 rounded-lg transition-all flex items-center justify-center gap-2 shadow-lg disabled:opacity-50"
          >
            {isLoading ? <Loader2 className="animate-spin" size={20} /> : <Instagram size={20} />}
            {isLoading ? 'Scanning...' : 'Find Matches'}
          </button>
        </form>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 p-6 overflow-y-auto">
        {isLoading && (
          <div className="flex flex-col items-center justify-center h-64 text-gray-500">
            <div className="mb-4 p-4 bg-indigo-50 rounded-full animate-pulse">
                <Search size={48} className="text-indigo-600" />
            </div>
            <p className="font-medium">{searchStatus}</p>
            <p className="text-xs mt-2 text-gray-400">Verifying profile existence on Instagram...</p>
          </div>
        )}

        {!isLoading && results.length === 0 && (
          <div className="flex flex-col items-center justify-center h-64 text-gray-400 border-2 border-dashed border-gray-200 rounded-2xl">
            <AlertCircle size={40} className="mb-4 opacity-20" />
            <p>Enter identity details above to begin social footprinting.</p>
          </div>
        )}

        {results.length > 0 && (
          <div className="space-y-4">
             <div className="flex items-center justify-between">
                <h3 className="text-lg font-bold text-gray-900">Matching Results</h3>
                <span className="text-xs font-medium text-gray-500 px-3 py-1 bg-gray-200 rounded-full">
                  {results.length} Potential Leads
                </span>
             </div>

             <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
               {results.map((res, index) => (
                 <div key={res.username} className="bg-white rounded-xl border border-gray-200 p-4 hover:shadow-md transition-all group">
                   <div className="flex justify-between items-start mb-4">
                      <div className="flex items-center gap-3">
                         <div className="w-12 h-12 bg-gradient-to-tr from-yellow-400 via-red-500 to-purple-600 rounded-full p-0.5">
                            <div className="w-full h-full bg-white rounded-full flex items-center justify-center">
                               <Instagram size={24} className="text-gray-900" />
                            </div>
                         </div>
                         <div>
                            <div className="font-bold text-gray-900 truncate max-w-[120px]">@{res.username}</div>
                            <div className={`text-[10px] font-bold uppercase tracking-tight ${res.exists === true ? 'text-green-600' : 'text-amber-500'}`}>
                              {res.exists === true ? 'Verified Profile' : 'Possible Match'}
                            </div>
                         </div>
                      </div>
                      <div className="text-right">
                         <div className="text-2xl font-black text-indigo-600">{res.score}</div>
                         <div className="text-[10px] text-gray-400 uppercase font-bold">Confidence</div>
                      </div>
                   </div>

                   <div className="mb-4">
                      <div className="text-[10px] text-gray-400 font-bold uppercase mb-1">Match Signals</div>
                      <div className="flex flex-wrap gap-1">
                        {res.signals.split(', ').map(sig => (
                          <span key={sig} className="px-2 py-0.5 bg-indigo-50 text-indigo-700 text-[10px] font-medium rounded-full border border-indigo-100">
                            {sig}
                          </span>
                        ))}
                      </div>
                   </div>

                   <a 
                    href={res.url} 
                    target="_blank" 
                    rel="noopener noreferrer"
                    className="flex items-center justify-center gap-2 w-full py-2 bg-gray-900 text-white rounded-lg text-sm font-bold hover:bg-black transition-colors"
                   >
                     View Profile <ExternalLink size={14} />
                   </a>
                 </div>
               ))}
             </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default IdentityMatcher;
